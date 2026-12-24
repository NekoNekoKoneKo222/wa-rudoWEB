import {
  AttackKind,
  BTN_DASH,
  BTN_DIVE,
  BTN_DOWN,
  BTN_GRAB,
  BTN_HEAVY,
  BTN_JUMP,
  BTN_LIGHT,
  BTN_SHOOT,
  BTN_SPECIAL,
  BTN_TECH,
  CELL_SIZE,
  Difficulty,
  FIXED_DT,
  GameModeId,
  GAME_MODES,
  INK_TYPES,
  InkType,
  InputPacket,
  MapConfig,
  MapId,
  MatchSummary,
  PaintCell,
  PlatformDef,
  PlayerSim,
  PlayerState,
  ProjectileSim,
  RagdollNode,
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
  SimEvent,
  SurfaceFace,
  Team,
  WeaponId,
  WEAPONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './types';
import { MAPS } from './maps';

export interface ActivePlatform {
  def: PlatformDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  crumbleTimer: number; // >0 shaking, <0 hidden/respawning
  respawnTimer: number;
  solid: boolean;
}

export interface DirtyCellRecord {
  id: number;
  owner: Team;
  amount: number;
  inkType: InkType;
  flowDir: number;
}

const GRAVITY = 1780;
const PLAYER_W = 42;
const PLAYER_H = 74;
const MAX_INK_CELLS_FLOW_PER_TICK = 48;

// Combo tag bits for naming
const CT_LIGHT = 1 << 0;
const CT_UP = 1 << 1;
const CT_AIR = 1 << 2;
const CT_DOWN = 1 << 3;
const CT_HEAVY = 1 << 4;
const CT_WALL = 1 << 5;
const CT_FLOOR = 1 << 6;
const CT_GRAB = 1 << 7;
const CT_RECOIL = 1 << 8;
const CT_SLIDE = 1 << 9;

interface RagdollConstraint {
  a: number;
  b: number;
  len: number;
}

const RAGDOLL_CONSTRAINTS: RagdollConstraint[] = [
  { a: RN_HEAD, b: RN_TORSO, len: 22 },
  { a: RN_TORSO, b: RN_PELVIS, len: 24 },
  { a: RN_TORSO, b: RN_L_ELBOW, len: 18 },
  { a: RN_L_ELBOW, b: RN_L_HAND, len: 17 },
  { a: RN_TORSO, b: RN_R_ELBOW, len: 18 },
  { a: RN_R_ELBOW, b: RN_R_HAND, len: 17 },
  { a: RN_PELVIS, b: RN_L_KNEE, len: 19 },
  { a: RN_L_KNEE, b: RN_L_FOOT, len: 18 },
  { a: RN_PELVIS, b: RN_R_KNEE, len: 19 },
  // Structural braces to keep silhouette human-like and limit insane folding
  { a: RN_HEAD, b: RN_PELVIS, len: 43 },
];

export function createRagdollNodes(cx: number, cy: number, vx = 0, vy = 0): RagdollNode[] {
  const dt = FIXED_DT;
  const node = (x: number, y: number, radius: number): RagdollNode => ({
    x, y, px: x - vx * dt, py: y - vy * dt, radius,
  });
  return [
    node(cx, cy - 26, 12),      // HEAD
    node(cx, cy - 4, 13),       // TORSO
    node(cx, cy + 18, 11),      // PELVIS
    node(cx - 16, cy - 2, 6),   // L_ELBOW
    node(cx - 28, cy + 10, 6),  // L_HAND
    node(cx + 16, cy - 2, 6),   // R_ELBOW
    node(cx + 28, cy + 10, 6),  // R_HAND
    node(cx - 9, cy + 34, 7),   // L_KNEE
    node(cx - 11, cy + 50, 7),  // L_FOOT
    node(cx + 11, cy + 34, 7),  // R_KNEE
  ];
}

export function createPlayerSim(
  id: string,
  slot: number,
  name: string,
  team: Team,
  weapon: WeaponId,
  inkType: InkType,
  isBot: boolean,
  difficulty: Difficulty,
  spawnX: number,
  spawnY: number
): PlayerSim {
  return {
    id, slot, name, team, isBot, difficulty, weapon, inkType,
    ready: isBot, connected: true,
    x: spawnX, y: spawnY, vx: 0, vy: 0, w: PLAYER_W, h: PLAYER_H,
    facing: team === Team.ORANGE ? 1 : -1,
    aimAngle: team === Team.ORANGE ? 0 : Math.PI,
    grounded: false, wallContact: 0, ceilingContact: false,
    jumpsLeft: 2, coyoteTimer: 0, jumpBufferTimer: 0,
    sliding: false, dashingTimer: 0, dashCooldown: 0,
    inkDive: false, wallClimbing: false,
    onInkType: InkType.NORMAL, onInkOwner: Team.NEUTRAL,
    state: PlayerState.NORMAL, stateTimer: 0, ragdollRecoveryBlend: 0,
    ragdollNodes: createRagdollNodes(spawnX, spawnY - PLAYER_H / 2),
    ragdollAngle: 0, ragdollAngVel: 0, techCooldown: 0,
    hitFlash: 0, invulnTimer: 1.0,
    hp: 100, maxHp: 100, ink: 100, maxInk: 100,
    shootCooldown: 0, meleeCooldown: 0, heavyCooldown: 0, specialCooldown: 0,
    attackKind: AttackKind.NONE, attackTimer: 0, attackComboStep: 0, attackComboReset: 0,
    grappleActive: false, grappleX: 0, grappleY: 0, grappleTargetId: null, grabTargetId: null,
    comboCount: 0, comboDamage: 0, comboInkGain: 0, comboTimer: 0, comboName: '', comboMult: 1, comboTags: 0, lastHitTime: 0,
    takenComboCount: 0, takenComboTimer: 0,
    kos: 0, deaths: 0, damageDealt: 0, maxCombo: 0, comboScore: 0, paintCount: 0, respawnTimer: 0,
    lastProcessedSeq: 0, inputBuffer: 0, inputBufferTimer: 0,
  };
}

export class PaintPhysicsWorld {
  mapId: MapId;
  map: MapConfig;
  modeId: GameModeId;
  tick = 0;
  time = 0;
  timeLeft = 180;
  countdown = 0;
  matchActive = true;
  matchEnded = false;
  isTraining = false;
  isDemo = false;

  platforms: ActivePlatform[] = [];
  cells: PaintCell[] = [];
  // Spatial lookup index per platform face for O(1) cell lookup
  private faceCellStart: Array<number[]> = [];
  private faceCellCount: Array<number[]> = [];
  dirtyCellIds = new Set<number>();
  dirtyCellsBuffer: DirtyCellRecord[] = [];
  paintedCellCount = 0;
  orangeCellCount = 0;
  blueCellCount = 0;

  players: PlayerSim[] = [];
  projectiles: ProjectileSim[] = [];
  nextProjectileId = 1;
  events: SimEvent[] = [];

  // Domination mode state
  domOwner: Team = Team.NEUTRAL;
  domProgress = 0; // -100 blue .. +100 orange
  orangeDomPoints = 0;
  blueDomPoints = 0;
  orangeKos = 0;
  blueKos = 0;

  private prevButtons = new Map<string, number>();
  private rngState = 133791;
  private flowCursor = 0;
  private lastExplodeTime = new Map<number, number>();
  lastPhysicsMs = 0;

  constructor(mapId: MapId = MapId.PAINT_FACTORY, modeId: GameModeId = GameModeId.TURF_PHYSICS) {
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.modeId = modeId;
    this.resetWorld(mapId, modeId);
  }

  private rand(): number {
    // Fast deterministic xorshift32
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return (this.rngState & 0xfffffff) / 0x10000000;
  }

  resetWorld(mapId: MapId, modeId: GameModeId): void {
    this.mapId = mapId;
    this.map = MAPS[mapId];
    this.modeId = modeId;
    const modeCfg = GAME_MODES.find(m => m.id === modeId) ?? GAME_MODES[0];
    this.timeLeft = modeCfg.durationSec;
    this.tick = 0;
    this.time = 0;
    this.matchEnded = false;
    this.matchActive = true;
    this.domOwner = Team.NEUTRAL;
    this.domProgress = 0;
    this.orangeDomPoints = 0;
    this.blueDomPoints = 0;
    this.orangeKos = 0;
    this.blueKos = 0;
    this.projectiles = [];
    this.events = [];
    this.dirtyCellIds.clear();
    this.dirtyCellsBuffer = [];
    this.prevButtons.clear();
    this.lastExplodeTime.clear();
    this.paintedCellCount = 0;
    this.orangeCellCount = 0;
    this.blueCellCount = 0;
    this.flowCursor = 0;

    this.platforms = this.map.platforms.map(def => ({
      def, x: def.x, y: def.y, vx: 0, vy: 0,
      crumbleTimer: 0, respawnTimer: 0, solid: true,
    }));

    this.buildPaintCells();
  }

  private buildPaintCells(): void {
    this.cells = [];
    this.faceCellStart = [];
    this.faceCellCount = [];
    let cid = 0;

    for (let pi = 0; pi < this.platforms.length; pi++) {
      const p = this.platforms[pi].def;
      const starts = [-1, -1, -1, -1];
      const counts = [0, 0, 0, 0];
      if (!p.paintable) {
        this.faceCellStart.push(starts);
        this.faceCellCount.push(counts);
        continue;
      }

      // Skip outer screen edges outside playable boundary
      const includeTop = p.y > 0;
      const includeBottom = p.y + p.h < WORLD_HEIGHT;
      const includeLeft = p.x > 0;
      const includeRight = p.x + p.w < WORLD_WIDTH;

      const horizCount = Math.max(1, Math.floor(p.w / CELL_SIZE));
      const vertCount = Math.max(1, Math.floor(p.h / CELL_SIZE));

      if (includeTop) {
        starts[SurfaceFace.TOP] = cid;
        counts[SurfaceFace.TOP] = horizCount;
        const cw = p.w / horizCount;
        for (let i = 0; i < horizCount; i++) {
          this.cells.push({
            id: cid++, platIndex: pi, face: SurfaceFace.TOP,
            x: p.x + i * cw, y: p.y, w: cw, h: 10,
            owner: Team.NEUTRAL, amount: 0, inkType: InkType.NORMAL,
            wetness: 0, flowDir: 0, updatedAt: 0,
          });
        }
      }

      if (includeBottom) {
        starts[SurfaceFace.BOTTOM] = cid;
        counts[SurfaceFace.BOTTOM] = horizCount;
        const cw = p.w / horizCount;
        for (let i = 0; i < horizCount; i++) {
          this.cells.push({
            id: cid++, platIndex: pi, face: SurfaceFace.BOTTOM,
            x: p.x + i * cw, y: p.y + p.h - 10, w: cw, h: 10,
            owner: Team.NEUTRAL, amount: 0, inkType: InkType.NORMAL,
            wetness: 0, flowDir: 0, updatedAt: 0,
          });
        }
      }

      if (includeLeft) {
        starts[SurfaceFace.LEFT] = cid;
        counts[SurfaceFace.LEFT] = vertCount;
        const ch = p.h / vertCount;
        for (let i = 0; i < vertCount; i++) {
          this.cells.push({
            id: cid++, platIndex: pi, face: SurfaceFace.LEFT,
            x: p.x, y: p.y + i * ch, w: 10, h: ch,
            owner: Team.NEUTRAL, amount: 0, inkType: InkType.NORMAL,
            wetness: 0, flowDir: 1, updatedAt: 0,
          });
        }
      }

      if (includeRight) {
        starts[SurfaceFace.RIGHT] = cid;
        counts[SurfaceFace.RIGHT] = vertCount;
        const ch = p.h / vertCount;
        for (let i = 0; i < vertCount; i++) {
          this.cells.push({
            id: cid++, platIndex: pi, face: SurfaceFace.RIGHT,
            x: p.x + p.w - 10, y: p.y + i * ch, w: 10, h: ch,
            owner: Team.NEUTRAL, amount: 0, inkType: InkType.NORMAL,
            wetness: 0, flowDir: 1, updatedAt: 0,
          });
        }
      }

      this.faceCellStart.push(starts);
      this.faceCellCount.push(counts);
    }
  }

  getTurfRatios(): { orange: number; blue: number; neutral: number } {
    const total = Math.max(1, this.cells.length);
    return {
      orange: (this.orangeCellCount / total) * 100,
      blue: (this.blueCellCount / total) * 100,
      neutral: ((total - this.orangeCellCount - this.blueCellCount) / total) * 100,
    };
  }

  applyCellPaint(cell: PaintCell, team: Team, inkType: InkType, amount: number, flowDir = 0): void {
    const prevOwner = cell.owner;
    if (prevOwner === team) {
      cell.amount = Math.min(1, cell.amount + amount * 0.7);
      cell.wetness = Math.min(1, cell.wetness + 0.5);
      cell.inkType = inkType;
    } else {
      if (prevOwner === Team.ORANGE) this.orangeCellCount--;
      else if (prevOwner === Team.BLUE) this.blueCellCount--;
      else this.paintedCellCount++;

      cell.owner = team;
      cell.inkType = inkType;
      cell.amount = Math.min(1, Math.max(0.45, amount));
      cell.wetness = 1.0;

      if (team === Team.ORANGE) this.orangeCellCount++;
      else if (team === Team.BLUE) this.blueCellCount++;
    }
    if (flowDir !== 0) cell.flowDir = Math.sign(flowDir);
    cell.updatedAt = this.time;
    this.dirtyCellIds.add(cell.id);

    // Explode ink auto-detonates when over-saturated
    if (inkType === InkType.EXPLODE && cell.amount >= 0.96) {
      const last = this.lastExplodeTime.get(cell.id) ?? -10;
      if (this.time - last > 3.2) {
        this.lastExplodeTime.set(cell.id, this.time);
        this.triggerInkExplosion(cell.x + cell.w * 0.5, cell.y + cell.h * 0.5, team, 130, 620, 14);
        cell.amount = 0.4;
      }
    }
  }

  paintRadius(x: number, y: number, radius: number, team: Team, inkType: InkType, flowDir = 0): number {
    if (team === Team.NEUTRAL) return 0;
    let painted = 0;
    const rSq = radius * radius;
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid || !plat.def.paintable) continue;
      // Fast AABB reject
      if (x + radius < plat.x || x - radius > plat.x + plat.def.w || y + radius < plat.y || y - radius > plat.y + plat.def.h) {
        continue;
      }
      const starts = this.faceCellStart[pi];
      const counts = this.faceCellCount[pi];
      for (let f = 0; f < 4; f++) {
        const s = starts[f];
        const c = counts[f];
        if (s < 0 || c <= 0) continue;
        for (let i = 0; i < c; i++) {
          const cell = this.cells[s + i];
          const cx = cell.x + cell.w * 0.5;
          const cy = cell.y + cell.h * 0.5;
          const dx = cx - x;
          const dy = cy - y;
          if (dx * dx + dy * dy <= rSq) {
            const dist = Math.sqrt(dx * dx + dy * dy);
            const amt = Math.max(0.35, 1 - dist / Math.max(1, radius));
            this.applyCellPaint(cell, team, inkType, amt, flowDir || (dx >= 0 ? 1 : -1));
            painted++;
          }
        }
      }
    }
    return painted;
  }

  private sampleCellAt(platIndex: number, face: SurfaceFace, worldX: number, worldY: number): PaintCell | null {
    const plat = this.platforms[platIndex];
    if (!plat || !plat.def.paintable) return null;
    const start = this.faceCellStart[platIndex][face];
    const count = this.faceCellCount[platIndex][face];
    if (start < 0 || count <= 0) return null;
    if (face === SurfaceFace.TOP || face === SurfaceFace.BOTTOM) {
      const t = (worldX - plat.x) / plat.def.w;
      const idx = Math.max(0, Math.min(count - 1, Math.floor(t * count)));
      return this.cells[start + idx] ?? null;
    } else {
      const t = (worldY - plat.y) / plat.def.h;
      const idx = Math.max(0, Math.min(count - 1, Math.floor(t * count)));
      return this.cells[start + idx] ?? null;
    }
  }

  syncCellPositionsForMovingPlatforms(): void {
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const p = this.platforms[pi];
      if (!p.def.moving) continue;
      const starts = this.faceCellStart[pi];
      const counts = this.faceCellCount[pi];
      for (let f = 0; f < 4; f++) {
        const s = starts[f];
        const c = counts[f];
        if (s < 0 || c <= 0) continue;
        if (f === SurfaceFace.TOP || f === SurfaceFace.BOTTOM) {
          const cw = p.def.w / c;
          const cy = f === SurfaceFace.TOP ? p.y : p.y + p.def.h - 10;
          for (let i = 0; i < c; i++) {
            this.cells[s + i].x = p.x + i * cw;
            this.cells[s + i].y = cy;
          }
        } else {
          const ch = p.def.h / c;
          const cx = f === SurfaceFace.LEFT ? p.x : p.x + p.def.w - 10;
          for (let i = 0; i < c; i++) {
            this.cells[s + i].x = cx;
            this.cells[s + i].y = p.y + i * ch;
          }
        }
      }
    }
  }

  flushDirtyCells(): DirtyCellRecord[] {
    this.dirtyCellsBuffer.length = 0;
    if (this.dirtyCellIds.size === 0) return this.dirtyCellsBuffer;
    for (const id of this.dirtyCellIds) {
      const c = this.cells[id];
      if (c) {
        this.dirtyCellsBuffer.push({
          id: c.id,
          owner: c.owner,
          amount: c.amount,
          inkType: c.inkType,
          flowDir: c.flowDir,
        });
      }
    }
    this.dirtyCellIds.clear();
    return this.dirtyCellsBuffer;
  }

  applyCellDeltas(deltas: DirtyCellRecord[]): void {
    for (const d of deltas) {
      const c = this.cells[d.id];
      if (!c) continue;
      if (c.owner !== d.owner) {
        if (c.owner === Team.ORANGE) this.orangeCellCount--;
        else if (c.owner === Team.BLUE) this.blueCellCount--;
        else this.paintedCellCount++;
        c.owner = d.owner;
        if (d.owner === Team.ORANGE) this.orangeCellCount++;
        else if (d.owner === Team.BLUE) this.blueCellCount++;
      }
      c.amount = d.amount;
      c.inkType = d.inkType;
      c.flowDir = d.flowDir;
      c.wetness = Math.min(1, c.wetness + 0.4);
      c.updatedAt = this.time;
    }
  }

  step(inputsByPlayerId: Map<string, InputPacket>, dt = FIXED_DT): void {
    const startT = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.tick++;
    this.time += dt;

    if (this.countdown > 0) {
      const prevSec = Math.ceil(this.countdown);
      this.countdown = Math.max(0, this.countdown - dt);
      const nextSec = Math.ceil(this.countdown);
      if (nextSec !== prevSec && nextSec >= 0) {
        this.events.push({ type: 'COUNTDOWN', x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2, amount: nextSec });
      }
      this.updatePlatforms(dt);
      this.lastPhysicsMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startT;
      return;
    }

    if (!this.isTraining && !this.isDemo && this.matchActive && !this.matchEnded) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.matchEnded = true;
        this.matchActive = false;
        this.events.push({ type: 'MATCH_END', x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
      }
    }

    this.updatePlatforms(dt);
    this.updateInkFlow(dt);

    // Update each player
    for (const p of this.players) {
      const input = inputsByPlayerId.get(p.id);
      this.stepPlayer(p, input, dt);
    }

    // Player-vs-player body separation & ragdoll bowling collision
    this.resolvePlayerCollisions();

    // Update projectiles
    this.updateProjectiles(dt);

    // Update domination zone
    if (this.modeId === GameModeId.INK_DOMINATION && !this.matchEnded && !this.isDemo) {
      this.updateDomination(dt);
    }

    this.lastPhysicsMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startT;
  }

  private updatePlatforms(dt: number): void {
    let anyMoving = false;
    for (const p of this.platforms) {
      const m = p.def.moving;
      if (m) {
        anyMoving = true;
        const prevX = p.x;
        const prevY = p.y;
        const offset = Math.sin(this.time * m.speed + m.phase) * m.amp;
        if (m.axis === 'x') {
          p.x = p.def.x + offset;
        } else {
          p.y = p.def.y + offset;
        }
        p.vx = (p.x - prevX) / dt;
        p.vy = (p.y - prevY) / dt;
      }

      if (p.def.crumble) {
        if (p.crumbleTimer > 0) {
          p.crumbleTimer -= dt;
          if (p.crumbleTimer <= 0) {
            p.solid = false;
            p.respawnTimer = 4.5;
            this.events.push({ type: 'SPLASH', x: p.x + p.def.w / 2, y: p.y + p.def.h / 2, team: Team.NEUTRAL, inkType: InkType.NORMAL, amount: 8 });
          }
        } else if (!p.solid) {
          p.respawnTimer -= dt;
          if (p.respawnTimer <= 0) {
            p.solid = true;
            p.crumbleTimer = 0;
          }
        }
      }
    }
    if (anyMoving) {
      this.syncCellPositionsForMovingPlatforms();
    }
  }

  private updateInkFlow(dt: number): void {
    if (this.cells.length === 0) return;
    const batch = Math.min(MAX_INK_CELLS_FLOW_PER_TICK, this.cells.length);
    for (let i = 0; i < batch; i++) {
      const idx = (this.flowCursor + i) % this.cells.length;
      const cell = this.cells[idx];
      if (cell.owner === Team.NEUTRAL || cell.wetness <= 0.05) continue;
      const cfg = INK_TYPES[cell.inkType];
      // Dry gradually
      cell.wetness = Math.max(0, cell.wetness - dt * 2.2 * (0.4 + cfg.viscosity));

      // Spread along surface if high volume & low viscosity
      if (cell.amount > 0.72 && cell.wetness > 0.45 && this.rand() < (1 - cfg.viscosity) * 0.45) {
        const plat = this.platforms[cell.platIndex];
        const s = this.faceCellStart[cell.platIndex][cell.face];
        const c = this.faceCellCount[cell.platIndex][cell.face];
        if (s >= 0 && c > 1) {
          const localIdx = idx - s;
          // Walls flow downward; floors/ceilings flow in flowDir
          const stepDir = (cell.face === SurfaceFace.LEFT || cell.face === SurfaceFace.RIGHT) ? 1 : (cell.flowDir || (this.rand() > 0.5 ? 1 : -1));
          const neighborIdx = localIdx + stepDir;
          if (neighborIdx >= 0 && neighborIdx < c) {
            const nb = this.cells[s + neighborIdx];
            if (nb.owner !== cell.owner || nb.amount < cell.amount - 0.14) {
              this.applyCellPaint(nb, cell.owner, cell.inkType, Math.min(0.55, cell.amount * 0.45), stepDir);
              cell.amount = Math.max(0.45, cell.amount - 0.08);
              this.dirtyCellIds.add(cell.id);
            }
          }
          // Ceiling/wall dripping particles & downward transfer
          if (cell.face === SurfaceFace.BOTTOM && plat.solid && this.rand() < 0.07) {
            this.events.push({
              type: 'SPLASH',
              x: cell.x + cell.w * 0.5,
              y: cell.y + cell.h,
              team: cell.owner,
              inkType: cell.inkType,
              amount: 1,
            });
            // Occasionally drip directly onto a floor cell below
            if (this.rand() < 0.25) {
              const tx = cell.x + cell.w * 0.5;
              for (let pi = 0; pi < this.platforms.length; pi++) {
                const p2 = this.platforms[pi];
                if (!p2.solid || p2.y <= cell.y + 30) continue;
                if (tx >= p2.x && tx <= p2.x + p2.def.w) {
                  const targetCell = this.sampleCellAt(pi, SurfaceFace.TOP, tx, p2.y);
                  if (targetCell) {
                    this.applyCellPaint(targetCell, cell.owner, cell.inkType, 0.4, 0);
                  }
                  break;
                }
              }
            }
          }
        }
      }
    }
    this.flowCursor = (this.flowCursor + batch) % this.cells.length;
  }

  private getGravityFactorAt(x: number, y: number, onInkType: InkType): number {
    let g = this.map.gravityScale;
    if (onInkType === InkType.GRAVITY) g *= INK_TYPES[InkType.GRAVITY].gravityScale;
    for (const z of this.map.gimmicks) {
      if (z.kind === 'GRAVITY_LOW' && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        g *= 0.42;
      } else if (z.kind === 'GRAVITY_REVERSE' && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) {
        g *= -0.58;
      }
    }
    return g;
  }

  private stepPlayer(p: PlayerSim, input: InputPacket | undefined, dt: number): void {
    // Timers
    p.shootCooldown = Math.max(0, p.shootCooldown - dt);
    p.meleeCooldown = Math.max(0, p.meleeCooldown - dt);
    p.heavyCooldown = Math.max(0, p.heavyCooldown - dt);
    p.specialCooldown = Math.max(0, p.specialCooldown - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.dashingTimer = Math.max(0, p.dashingTimer - dt);
    p.techCooldown = Math.max(0, p.techCooldown - dt);
    p.hitFlash = Math.max(0, p.hitFlash - dt);
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.attackComboReset = Math.max(0, p.attackComboReset - dt);
    if (p.attackComboReset <= 0) p.attackComboStep = 0;
    p.inputBufferTimer = Math.max(0, p.inputBufferTimer - dt);
    if (p.inputBufferTimer <= 0) p.inputBuffer = 0;

    if (p.comboTimer > 0) {
      p.comboTimer -= dt;
      if (p.comboTimer <= 0) {
        if (p.comboCount >= 2) {
          const score = Math.round(p.comboDamage * p.comboMult * 10);
          p.comboScore += score;
        }
        p.comboCount = 0;
        p.comboDamage = 0;
        p.comboInkGain = 0;
        p.comboName = '';
        p.comboMult = 1;
        p.comboTags = 0;
      }
    }
    if (p.takenComboTimer > 0) {
      p.takenComboTimer -= dt;
      if (p.takenComboTimer <= 0) p.takenComboCount = 0;
    }

    // Handle KO respawn
    if (p.state === PlayerState.KO) {
      p.respawnTimer -= dt;
      if (p.respawnTimer <= 0) {
        this.respawnPlayer(p);
      }
      return;
    }

    const buttons = input?.buttons ?? 0;
    const prev = this.prevButtons.get(p.id) ?? 0;
    const pressed = buttons & ~prev;
    this.prevButtons.set(p.id, buttons);
    if (input) {
      p.lastProcessedSeq = input.seq;
      p.aimAngle = input.aimAngle;
    }

    // Input buffer for attacks & jump so high ping feels snappy
    if (pressed & (BTN_LIGHT | BTN_HEAVY | BTN_SPECIAL | BTN_GRAB)) {
      p.inputBuffer |= pressed & (BTN_LIGHT | BTN_HEAVY | BTN_SPECIAL | BTN_GRAB);
      p.inputBufferTimer = 0.14;
    }
    if (pressed & BTN_JUMP) p.jumpBufferTimer = 0.13;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    // Passive HP & Ink regen
    const ownInk = p.onInkOwner === p.team;
    const enemyInk = p.onInkOwner !== Team.NEUTRAL && p.onInkOwner !== p.team;
    if (p.inkDive && ownInk) {
      p.ink = Math.min(p.maxInk, p.ink + 42 * dt);
      p.hp = Math.min(p.maxHp, p.hp + 12 * dt);
    } else {
      p.ink = Math.min(p.maxInk, p.ink + (ownInk ? 19 : 11) * dt);
    }
    if (enemyInk && p.state === PlayerState.NORMAL && !p.invulnTimer) {
      p.hp = Math.max(10, p.hp - 3.5 * dt);
    }

    // State branching
    if (p.state === PlayerState.RAGDOLL) {
      this.stepRagdoll(p, input, pressed, dt);
      return;
    }

    if (p.state === PlayerState.STAGGER) {
      p.stateTimer -= dt;
      // Allow tech dodge out of stagger
      if ((pressed & BTN_TECH) && p.techCooldown <= 0) {
        this.performTechRecovery(p, input);
      }
      this.integrateNormalBody(p, 0, false, false, dt);
      if (p.stateTimer <= 0) {
        p.state = PlayerState.NORMAL;
      }
      return;
    }

    // Grab hold follow
    if (p.grabTargetId) {
      const target = this.players.find(pl => pl.id === p.grabTargetId);
      if (!target || target.state === PlayerState.KO || (pressed & BTN_LIGHT) || (pressed & BTN_HEAVY) || (pressed & BTN_GRAB) || p.attackTimer <= 0.05) {
        if (target && target.state !== PlayerState.KO) {
          const throwAngle = input ? input.aimAngle : (p.facing > 0 ? -0.45 : Math.PI + 0.45);
          this.applyHit(p, target, 14, 920, throwAngle, AttackKind.THROW, true, CT_GRAB);
        }
        p.grabTargetId = null;
      } else {
        target.x = p.x + p.facing * 44;
        target.y = p.y - 18;
        target.vx = 0;
        target.vy = 0;
      }
    }

    // Grapple tether pull
    if (p.grappleActive) {
      const dx = p.grappleX - (p.x + p.w / 2);
      const dy = p.grappleY - (p.y + p.h / 2);
      const dist = Math.hypot(dx, dy);
      if (p.grappleTargetId) {
        const tgt = this.players.find(t => t.id === p.grappleTargetId);
        if (tgt && tgt.state !== PlayerState.KO) {
          p.grappleX = tgt.x + tgt.w / 2;
          p.grappleY = tgt.y + tgt.h / 2;
          const pull = 1280 * dt;
          tgt.vx -= (dx / Math.max(1, dist)) * pull;
          tgt.vy -= (dy / Math.max(1, dist)) * pull;
        } else {
          p.grappleActive = false;
        }
      }
      if (dist < 46 || p.attackTimer <= 0) {
        p.grappleActive = false;
        p.grappleTargetId = null;
      } else {
        p.vx += (dx / dist) * 2100 * dt;
        p.vy += (dy / dist) * 2100 * dt;
      }
    }

    const moveX = input?.moveX ?? 0;
    const moveY = input?.moveY ?? 0;
    const downHeld = Boolean(buttons & BTN_DOWN) || moveY > 0.55;
    const diveHeld = Boolean(buttons & BTN_DIVE);

    // Ink dive (own ink or wall climb)
    p.inkDive = diveHeld && ownInk && (p.grounded || p.wallContact !== 0);
    p.sliding = downHeld && p.grounded && Math.abs(p.vx) > 210;
    p.wallClimbing = false;

    const inkCfg = INK_TYPES[p.onInkType];
    const speedFactor = ownInk
      ? inkCfg.speedMult * (p.inkDive ? 1.28 : 1.0)
      : (enemyInk ? (p.onInkType === InkType.STICKY ? 0.5 : 0.76) : 1.0);
    const maxSpeed = 420 * speedFactor * (p.sliding ? 1.15 : 1.0);
    const accel = (p.grounded ? 3100 : 1950) * (p.onInkType === InkType.SLIP && p.grounded ? 0.58 : 1.0);

    if (Math.abs(moveX) > 0.08 && p.dashingTimer <= 0) {
      p.facing = moveX > 0 ? 1 : -1;
      const targetVx = moveX * maxSpeed;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + accel * dt);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - accel * dt);
    }

    // Dash
    if ((pressed & BTN_DASH) && p.dashCooldown <= 0 && p.ink >= 8) {
      const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : p.facing;
      p.vx = dir * 790 * (ownInk ? 1.15 : 1.0);
      p.vy *= 0.25;
      p.dashingTimer = 0.17;
      p.dashCooldown = 0.65;
      p.ink = Math.max(0, p.ink - 8);
      // Paint dash trail
      this.paintRadius(p.x + p.w / 2, p.y + p.h, 38, p.team, p.inkType, dir);
      this.events.push({ type: 'SPLASH', x: p.x + p.w / 2, y: p.y + p.h - 10, team: p.team, inkType: p.inkType, amount: 5 });
    }

    // Wall climbing on own ink or GRIP ink
    if (p.wallContact !== 0 && !p.grounded && (diveHeld || moveY < -0.3) && (ownInk || p.onInkType === InkType.GRIP)) {
      p.wallClimbing = true;
      p.vy = -340;
      p.jumpsLeft = 1;
    }

    // Jumping (ground + coyote + wall jump + double jump)
    if (p.jumpBufferTimer > 0) {
      const bounceBoost = (ownInk && p.onInkType === InkType.BOUNCE) ? 1.24 : 1.0;
      const stickyPenalty = (enemyInk && p.onInkType === InkType.STICKY) ? 0.72 : 1.0;
      if (p.grounded || p.coyoteTimer > 0) {
        p.vy = -720 * bounceBoost * stickyPenalty;
        p.grounded = false;
        p.coyoteTimer = 0;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
        this.events.push({ type: 'SPLASH', x: p.x + p.w / 2, y: p.y + p.h, team: p.team, inkType: p.inkType, amount: 3 });
      } else if (p.wallContact !== 0) {
        p.vx = -p.wallContact * 560;
        p.vy = -685 * stickyPenalty;
        p.facing = -p.wallContact;
        p.jumpBufferTimer = 0;
        p.jumpsLeft = 1;
      } else if (p.jumpsLeft > 0) {
        p.vy = -660 * stickyPenalty;
        p.jumpsLeft--;
        p.jumpBufferTimer = 0;
        this.events.push({ type: 'SPLASH', x: p.x + p.w / 2, y: p.y + p.h, team: p.team, inkType: p.inkType, amount: 4 });
      }
    }

    // Roller passive painting while moving fast/sliding
    if (p.weapon === WeaponId.ROLLER_DASH && p.grounded && Math.abs(p.vx) > 150) {
      this.paintRadius(p.x + p.w / 2, p.y + p.h, 30, p.team, p.inkType, p.facing);
    }

    // Weapons & Attacks
    const wp = WEAPONS[p.weapon];
    if ((buttons & BTN_SHOOT) && p.shootCooldown <= 0 && p.ink >= wp.shootInkCost && !p.inkDive) {
      this.fireWeapon(p, wp);
    }

    if ((p.inputBuffer & BTN_SPECIAL) && p.specialCooldown <= 0 && p.ink >= wp.specialInkCost && !p.inkDive) {
      p.inputBuffer &= ~BTN_SPECIAL;
      this.performSpecial(p, wp, moveX, moveY);
    } else if ((p.inputBuffer & BTN_HEAVY) && p.heavyCooldown <= 0 && p.ink >= wp.heavyInkCost && !p.inkDive) {
      p.inputBuffer &= ~BTN_HEAVY;
      this.performMelee(p, wp, AttackKind.HEAVY, moveY);
    } else if ((p.inputBuffer & BTN_GRAB) && p.meleeCooldown <= 0 && !p.grabTargetId && !p.inkDive) {
      p.inputBuffer &= ~BTN_GRAB;
      this.performGrab(p);
    } else if ((p.inputBuffer & BTN_LIGHT) && p.meleeCooldown <= 0 && !p.inkDive) {
      p.inputBuffer &= ~BTN_LIGHT;
      const kind = !p.grounded
        ? AttackKind.AIR
        : (moveY < -0.5 ? AttackKind.UP : (moveY > 0.5 ? AttackKind.DOWN : AttackKind.LIGHT));
      this.performMelee(p, wp, kind, moveY);
    }

    this.integrateNormalBody(p, moveX, downHeld, p.inkDive, dt);

    // Smooth ragdoll recovery blend fade
    if (p.ragdollRecoveryBlend > 0) {
      p.ragdollRecoveryBlend = Math.max(0, p.ragdollRecoveryBlend - dt * 4.5);
    }
  }

  private integrateNormalBody(p: PlayerSim, moveX: number, downHeld: boolean, diving: boolean, dt: number): void {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    const gravMult = this.getGravityFactorAt(cx, cy, p.onInkType);
    const fastFall = downHeld && !p.grounded ? 1.58 : 1.0;

    if (p.dashingTimer <= 0 && !p.wallClimbing) {
      p.vy += GRAVITY * gravMult * fastFall * dt;
    }

    // Clamp terminal velocity
    p.vy = Math.max(-1350, Math.min(1350, p.vy));

    // Apply horizontal friction when grounded
    if (p.grounded && Math.abs(moveX) < 0.08 && p.dashingTimer <= 0) {
      const inkFriction = p.onInkOwner !== Team.NEUTRAL ? INK_TYPES[p.onInkType].friction : 1.0;
      const mapFriction = this.map.defaultFriction * inkFriction;
      const drag = Math.exp(-8.5 * mapFriction * dt);
      p.vx *= drag;
      if (Math.abs(p.vx) < 4) p.vx = 0;
    } else if (!p.grounded) {
      p.vx *= Math.exp(-1.1 * dt);
    }

    // Apply Boost ink thrust
    if (p.grounded && p.onInkOwner === p.team && p.onInkType === InkType.BOOST) {
      p.vx += p.facing * 680 * dt;
    }

    // Horizontal move + collisions
    p.x += p.vx * dt;
    p.wallContact = 0;
    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid || plat.def.oneWay) continue;
      if (this.aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.def.w, plat.def.h)) {
        if (p.vx > 0) {
          p.x = plat.x - p.w;
          p.wallContact = 1;
          const cell = this.sampleCellAt(pi, SurfaceFace.LEFT, p.x + p.w, p.y + p.h * 0.5);
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
          }
        } else if (p.vx < 0) {
          p.x = plat.x + plat.def.w;
          p.wallContact = -1;
          const cell = this.sampleCellAt(pi, SurfaceFace.RIGHT, p.x, p.y + p.h * 0.5);
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
          }
        }
        p.vx = 0;
      }
    }

    // Vertical move + collisions
    const prevGrounded = p.grounded;
    p.y += p.vy * dt;
    p.grounded = false;
    p.ceilingContact = false;
    if (prevGrounded) p.coyoteTimer = 0.11;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    for (let pi = 0; pi < this.platforms.length; pi++) {
      const plat = this.platforms[pi];
      if (!plat.solid) continue;
      if (this.aabbOverlap(p.x, p.y, p.w, p.h, plat.x, plat.y, plat.def.w, plat.def.h)) {
        if (p.vy >= 0) {
          p.y = plat.y - p.h;
          // Sample floor ink
          const cell = this.sampleCellAt(pi, SurfaceFace.TOP, p.x + p.w * 0.5, plat.y);
          const bounceRest = Math.max(
            plat.def.restitution ?? 0,
            cell && cell.owner !== Team.NEUTRAL ? INK_TYPES[cell.inkType].restitution : 0
          );
          if (cell) {
            p.onInkOwner = cell.owner;
            p.onInkType = cell.inkType;
            if (cell.owner === p.team && cell.inkType === InkType.BOOST && Math.abs(moveX) > 0.1) {
              p.vx += Math.sign(moveX) * 260;
            }
          } else {
            p.onInkOwner = Team.NEUTRAL;
            p.onInkType = InkType.NORMAL;
          }
          // Crumbling ruins trigger
          if (plat.def.crumble && plat.crumbleTimer === 0) {
            plat.crumbleTimer = 1.45;
          }
          // Carry on moving platform
          p.x += plat.vx * dt;

          if (bounceRest > 0.95 && Math.abs(p.vy) > 360) {
            p.vy = -Math.abs(p.vy) * Math.min(1.18, bounceRest * 0.88);
            this.events.push({ type: 'BOUNCE', x: p.x + p.w / 2, y: p.y + p.h, power: Math.abs(p.vy) });
          } else {
            p.vy = 0;
            p.grounded = true;
            p.jumpsLeft = 2;
          }
        } else if (p.vy < 0 && !plat.def.oneWay) {
          p.y = plat.y + plat.def.h;
          const cell = this.sampleCellAt(pi, SurfaceFace.BOTTOM, p.x + p.w * 0.5, p.y);
          if (cell && cell.owner === p.team && cell.inkType === InkType.GRIP && diving) {
            p.vy = 0;
            p.ceilingContact = true;
          } else {
            p.vy = 0;
            p.ceilingContact = true;
          }
        }
      }
    }

    // Map gimmicks (conveyors, jump pads, bumpers)
    const pcx = p.x + p.w * 0.5;
    const pcy = p.y + p.h * 0.5;
    for (const g of this.map.gimmicks) {
      if (g.kind === 'CONVEYOR' && p.grounded && pcx >= g.x && pcx <= g.x + g.w && Math.abs(p.y + p.h - g.y - 20) < 34) {
        p.x += (g.vx ?? 0) * dt;
      } else if (g.kind === 'JUMP_PAD' && this.aabbOverlap(p.x, p.y, p.w, p.h, g.x, g.y, g.w, g.h)) {
        p.vy = g.vy ?? -1000;
        p.grounded = false;
        p.jumpsLeft = 1;
        this.events.push({ type: 'BOUNCE', x: g.x + g.w / 2, y: g.y, power: 900 });
      } else if (g.kind === 'BUMPER') {
        const bx = g.x + g.w * 0.5;
        const by = g.y + g.h * 0.5;
        const br = g.radius ?? 34;
        const dx = pcx - bx;
        const dy = pcy - by;
        const dist = Math.hypot(dx, dy);
        if (dist < br + 28 && dist > 0.1) {
          const nx = dx / dist;
          const ny = dy / dist;
          p.vx = nx * 840;
          p.vy = ny * 780;
          p.x += nx * (br + 30 - dist);
          p.y += ny * (br + 30 - dist);
          this.events.push({ type: 'BOUNCE', x: bx, y: by, power: 820 });
        }
      }
    }

    // Safety clamp inside arena
    p.x = Math.max(48, Math.min(WORLD_WIDTH - 48 - p.w, p.x));
    p.y = Math.max(48, Math.min(WORLD_HEIGHT - 48 - p.h, p.y));
  }

  private enterRagdoll(p: PlayerSim, impulseVx: number, impulseVy: number, duration: number): void {
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.5;
    p.state = PlayerState.RAGDOLL;
    p.stateTimer = Math.min(2.6, Math.max(0.55, duration));
    p.grabTargetId = null;
    p.grappleActive = false;
    p.inkDive = false;
    p.ragdollNodes = createRagdollNodes(cx, cy, impulseVx, impulseVy);
    // Add realistic torque/spin based on impact direction
    const spin = (impulseVx * 0.008) + (this.rand() - 0.5) * 4;
    p.ragdollNodes[RN_HEAD].px -= spin * 1.4;
    p.ragdollNodes[RN_L_FOOT].px += spin * 1.2;
    p.ragdollAngVel = spin * 6;
    this.events.push({ type: 'RAGDOLL_START', x: cx, y: cy, playerId: p.id, team: p.team });
  }

  private stepRagdoll(p: PlayerSim, input: InputPacket | undefined, pressed: number, dt: number): void {
    p.stateTimer -= dt;
    const moveX = input?.moveX ?? 0;
    const torso = p.ragdollNodes[RN_TORSO];
    const gravMult = this.getGravityFactorAt(torso.x, torso.y, p.onInkType);

    // Tech recovery button (R) when grounded/wall or mid-spin
    if ((pressed & BTN_TECH) && p.techCooldown <= 0 && p.stateTimer < 1.9) {
      this.performTechRecovery(p, input);
      return;
    }

    // Verlet integration on all 10 articulated body joints
    const nodes = p.ragdollNodes;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = Math.max(-28, Math.min(28, (n.x - n.px) * 0.992));
      const vy = Math.max(-28, Math.min(28, (n.y - n.py) * 0.992));
      n.px = n.x;
      n.py = n.y;
      n.x += vx + moveX * 0.28; // Limited air control during ragdoll!
      n.y += vy + GRAVITY * gravMult * dt * dt;
    }

    // Solve bone distance constraints (4 iterations for solid joints)
    for (let iter = 0; iter < 4; iter++) {
      for (const c of RAGDOLL_CONSTRAINTS) {
        const a = nodes[c.a];
        const b = nodes[c.b];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 0.001;
        const diff = (dist - c.len) / dist * 0.5;
        a.x += dx * diff;
        a.y += dy * diff;
        b.x -= dx * diff;
        b.y -= dy * diff;
      }

      // Collide every node against arena platforms & bumpers
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        for (let pi = 0; pi < this.platforms.length; pi++) {
          const plat = this.platforms[pi];
          if (!plat.solid) continue;
          const closestX = Math.max(plat.x, Math.min(plat.x + plat.def.w, n.x));
          const closestY = Math.max(plat.y, Math.min(plat.y + plat.def.h, n.y));
          const dx = n.x - closestX;
          const dy = n.y - closestY;
          const dSq = dx * dx + dy * dy;
          if (dSq < n.radius * n.radius) {
            const dist = Math.sqrt(dSq) || 0.001;
            const nx = dx / dist;
            const ny = dy / dist;
            const pen = n.radius - dist;
            n.x += nx * pen;
            n.y += ny * pen;

            const vx = n.x - n.px;
            const vy = n.y - n.py;
            const speed = Math.hypot(vx, vy);

            // Sample ink bounce/friction
            let face = SurfaceFace.TOP;
            if (Math.abs(nx) > Math.abs(ny)) face = nx > 0 ? SurfaceFace.RIGHT : SurfaceFace.LEFT;
            else face = ny > 0 ? SurfaceFace.BOTTOM : SurfaceFace.TOP;
            const cell = this.sampleCellAt(pi, face, closestX, closestY);
            const inkCfg = cell && cell.owner !== Team.NEUTRAL ? INK_TYPES[cell.inkType] : INK_TYPES[InkType.NORMAL];
            const rest = Math.min(1.08, Math.max(0.32, (plat.def.restitution ?? 0.38) + (cell && cell.owner !== Team.NEUTRAL ? inkCfg.restitution * 0.45 : 0)));
            const fric = Math.max(0.08, Math.min(0.95, inkCfg.friction * 0.55));

            if (iter === 0 && speed > 7.5) {
              // High-speed ragdoll wall/floor slam! Register PINBALL / BOUNCE bonus
              const vn = vx * nx + vy * ny;
              if (vn < -5.5) {
                n.px = n.x + (vx - (1 + rest) * vn * nx) * (1 - fric * 0.15);
                n.py = n.y + (vy - (1 + rest) * vn * ny) * (1 - fric * 0.15);
                if (i === RN_TORSO || i === RN_HEAD) {
                  this.events.push({ type: 'BOUNCE', x: n.x, y: n.y, power: speed * 60, team: p.team });
                  if (this.modeId === GameModeId.RAGDOLL_MAYHEM && speed > 13) {
                    this.applySelfWallDamage(p, Math.min(10, speed * 0.35), Math.abs(nx) > Math.abs(ny) ? CT_WALL : CT_FLOOR);
                  } else if (speed > 16) {
                    this.applySelfWallDamage(p, Math.min(5, speed * 0.18), Math.abs(nx) > Math.abs(ny) ? CT_WALL : CT_FLOOR);
                  }
                }
              }
            }
          }
        }

        // Bumpers
        for (const g of this.map.gimmicks) {
          if (g.kind !== 'BUMPER') continue;
          const bx = g.x + g.w * 0.5;
          const by = g.y + g.h * 0.5;
          const br = g.radius ?? 34;
          const dx = n.x - bx;
          const dy = n.y - by;
          const dist = Math.hypot(dx, dy);
          if (dist < br + n.radius && dist > 0.1) {
            const nx = dx / dist;
            const ny = dy / dist;
            n.x = bx + nx * (br + n.radius + 2);
            n.y = by + ny * (br + n.radius + 2);
            n.px = n.x - nx * 18;
            n.py = n.y - ny * 18;
            if (i === RN_TORSO) {
              this.events.push({ type: 'BOUNCE', x: bx, y: by, power: 980 });
            }
          }
        }

        // Hard world bounds
        n.x = Math.max(54, Math.min(WORLD_WIDTH - 54, n.x));
        n.y = Math.max(54, Math.min(WORLD_HEIGHT - 54, n.y));
      }
    }

    // Sync canonical player position/velocity from torso node (smooth!)
    p.x = torso.x - p.w * 0.5;
    p.y = torso.y - p.h * 0.5;
    p.vx = (torso.x - torso.px) / dt;
    p.vy = (torso.y - torso.py) / dt;
    p.ragdollAngle = Math.atan2(nodes[RN_HEAD].y - nodes[RN_PELVIS].y, nodes[RN_HEAD].x - nodes[RN_PELVIS].x) + Math.PI / 2;

    if (p.stateTimer <= 0) {
      p.state = PlayerState.NORMAL;
      p.ragdollRecoveryBlend = 1.0;
      p.vx *= 0.65;
      p.vy = Math.min(p.vy * 0.5, -180);
      p.jumpsLeft = 1;
      p.invulnTimer = 0.25;
      this.events.push({ type: 'RAGDOLL_END', x: torso.x, y: torso.y, playerId: p.id, team: p.team });
    }
  }

  private performTechRecovery(p: PlayerSim, input: InputPacket | undefined): void {
    const dir = input && Math.abs(input.moveX) > 0.2 ? Math.sign(input.moveX) : p.facing;
    p.state = PlayerState.NORMAL;
    p.stateTimer = 0;
    p.techCooldown = 1.4;
    p.invulnTimer = 0.35;
    p.ragdollRecoveryBlend = 1.0;
    p.vx = dir * 480;
    p.vy = -440;
    p.jumpsLeft = 1;
    p.takenComboCount = 0;
    this.events.push({ type: 'TECH', x: p.x + p.w / 2, y: p.y + p.h / 2, playerId: p.id, team: p.team });
  }

  private applySelfWallDamage(victim: PlayerSim, dmg: number, tag: number): void {
    // Credit last attacker if within combo window
    const attacker = this.players.find(pl => pl.team !== victim.team && (this.time - pl.lastHitTime) < 2.2);
    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitFlash = 0.14;
    if (attacker) {
      attacker.damageDealt += dmg;
      attacker.comboDamage += dmg;
      attacker.comboTags |= tag;
      attacker.comboName = this.resolveComboName(attacker.comboTags, attacker.comboCount);
      attacker.comboTimer = 2.0;
    }
    this.events.push({ type: 'HIT', x: victim.x + victim.w / 2, y: victim.y + victim.h / 2, amount: Math.round(dmg), team: victim.team });
    if (victim.hp <= 0) {
      this.triggerKO(attacker ?? null, victim);
    }
  }

  private fireWeapon(p: PlayerSim, wp: typeof WEAPONS[0]): void {
    p.shootCooldown = wp.shootCooldown;
    p.ink = Math.max(0, p.ink - wp.shootInkCost);
    p.attackKind = AttackKind.SHOOT;
    p.attackTimer = Math.min(0.22, wp.shootCooldown);

    const cx = p.x + p.w * 0.5 + Math.cos(p.aimAngle) * 26;
    const cy = p.y + p.h * 0.42 + Math.sin(p.aimAngle) * 26;

    for (let i = 0; i < wp.shootCount; i++) {
      const spread = (this.rand() - 0.5) * 2 * wp.shootSpread;
      const ang = p.aimAngle + spread;
      this.projectiles.push({
        id: this.nextProjectileId++,
        ownerId: p.id,
        team: p.team,
        inkType: p.inkType,
        weapon: p.weapon,
        x: cx,
        y: cy,
        vx: Math.cos(ang) * wp.shootSpeed,
        vy: Math.sin(ang) * wp.shootSpeed,
        radius: wp.shootRadius,
        damage: wp.shootDamage,
        knockback: p.weapon === WeaponId.PAINT_CANNON ? 640 : 210,
        life: 1.5,
        maxLife: 1.5,
        gravityScale: p.weapon === WeaponId.GRAVITY_BRUSH ? 0.35 : 0.72,
        isSpecial: false,
      });
    }

    // Recoil propulsion! Enables RECOIL FLY when shooting downward
    const rx = -Math.cos(p.aimAngle) * wp.shootRecoil;
    const ry = -Math.sin(p.aimAngle) * wp.shootRecoil;
    p.vx += rx * 0.65;
    if (Math.sin(p.aimAngle) > 0.45 && !p.grounded) {
      p.vy = Math.min(p.vy, 0) + ry * 1.15;
      p.comboTags |= CT_RECOIL;
    }

    this.events.push({ type: 'SHOOT', x: cx, y: cy, team: p.team, weapon: p.weapon, inkType: p.inkType });
  }

  private performMelee(p: PlayerSim, wp: typeof WEAPONS[0], kind: AttackKind, moveY: number): void {
    const isHeavy = kind === AttackKind.HEAVY;
    const range = isHeavy ? wp.heavyRange : wp.lightRange;
    const dmg = isHeavy ? wp.heavyDamage : wp.lightDamage;
    const kb = isHeavy ? wp.heavyKnockback : wp.lightKnockback;

    p.attackKind = kind;
    p.attackTimer = isHeavy ? 0.30 : 0.18;
    p.meleeCooldown = isHeavy ? wp.heavyCooldown * 0.6 : wp.lightCooldown;
    if (isHeavy) {
      p.heavyCooldown = wp.heavyCooldown;
      p.ink = Math.max(0, p.ink - wp.heavyInkCost);
    }

    if (kind === AttackKind.LIGHT) {
      p.attackComboStep = (p.attackComboStep + 1) % 3;
      p.attackComboReset = 0.7;
    }

    let angle = p.facing > 0 ? -0.18 : Math.PI + 0.18;
    let tag = CT_LIGHT;
    if (kind === AttackKind.UP) {
      angle = -Math.PI * 0.5 + (p.facing * 0.22);
      tag = CT_UP;
    } else if (kind === AttackKind.DOWN) {
      angle = Math.PI * 0.5 - (p.facing * 0.22);
      tag = CT_DOWN;
    } else if (kind === AttackKind.AIR) {
      angle = moveY > 0.4 ? Math.PI * 0.48 : (p.facing > 0 ? -0.25 : Math.PI + 0.25);
      tag = CT_AIR;
    } else if (isHeavy) {
      angle = p.facing > 0 ? -0.35 : Math.PI + 0.35;
      tag = CT_HEAVY;
    }
    if (p.sliding) tag |= CT_SLIDE;

    const hx = p.x + p.w * 0.5 + Math.cos(angle) * (range * 0.62);
    const hy = p.y + p.h * 0.46 + Math.sin(angle) * (range * 0.62);

    // Small forward lunge
    p.vx += Math.cos(angle) * (isHeavy ? 320 : 190);
    if (kind === AttackKind.UP) p.vy = Math.min(p.vy, -240);

    // Paint swing arc
    this.paintRadius(hx, hy, isHeavy ? 62 : 44, p.team, p.inkType, p.facing);
    this.events.push({ type: 'MELEE', x: hx, y: hy, team: p.team, weapon: p.weapon, amount: isHeavy ? 2 : 1 });

    // Hit enemies inside arc
    for (const target of this.players) {
      if (target.id === p.id || target.team === p.team || target.state === PlayerState.KO) continue;
      const tcx = target.x + target.w * 0.5;
      const tcy = target.y + target.h * 0.5;
      const dist = Math.hypot(tcx - hx, tcy - hy);
      if (dist <= range * 0.72 + 26) {
        const shouldRagdoll = isHeavy || kb >= wp.ragdollThreshold || target.takenComboCount >= 4;
        this.applyHit(p, target, dmg, kb, angle, kind, shouldRagdoll, tag);
      }
    }
  }

  private performGrab(p: PlayerSim): void {
    p.attackKind = AttackKind.GRAB;
    p.attackTimer = 0.52;
    p.meleeCooldown = 0.45;
    const gx = p.x + p.w * 0.5 + p.facing * 52;
    const gy = p.y + p.h * 0.46;
    for (const target of this.players) {
      if (target.id === p.id || target.team === p.team || target.state === PlayerState.KO) continue;
      const dist = Math.hypot(target.x + target.w * 0.5 - gx, target.y + target.h * 0.5 - gy);
      if (dist < 62) {
        p.grabTargetId = target.id;
        target.state = PlayerState.STAGGER;
        target.stateTimer = 0.55;
        this.events.push({ type: 'HIT', x: gx, y: gy, amount: 0, text: 'GRAB', team: p.team });
        break;
      }
    }
  }

  private performSpecial(p: PlayerSim, wp: typeof WEAPONS[0], moveX: number, moveY: number): void {
    p.specialCooldown = wp.specialCooldown;
    p.ink = Math.max(0, p.ink - wp.specialInkCost);
    p.attackKind = AttackKind.SPECIAL;
    p.attackTimer = 0.36;

    const dir = Math.abs(moveX) > 0.1 ? Math.sign(moveX) : p.facing;
    const cx = p.x + p.w * 0.5;
    const cy = p.y + p.h * 0.48;

    switch (p.weapon) {
      case WeaponId.PAINT_PISTOL: {
        // Burst fan splash of 7 ink rounds
        for (let i = -3; i <= 3; i++) {
          const ang = p.aimAngle + i * 0.14;
          this.projectiles.push({
            id: this.nextProjectileId++, ownerId: p.id, team: p.team, inkType: p.inkType, weapon: p.weapon,
            x: cx, y: cy, vx: Math.cos(ang) * 900, vy: Math.sin(ang) * 900, radius: 10,
            damage: wp.specialDamage, knockback: wp.specialKnockback, life: 1.0, maxLife: 1.0, gravityScale: 0.55, isSpecial: true,
          });
        }
        break;
      }
      case WeaponId.INK_BLADE: {
        // Flash dash slash through enemies!
        p.vx = dir * 1080;
        p.vy = moveY < -0.2 ? -420 : -80;
        this.paintRadius(cx + dir * 80, cy, 78, p.team, p.inkType, dir);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === PlayerState.KO) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 190) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, -Math.PI * 0.42, AttackKind.SPECIAL, true, CT_UP | CT_AIR);
          }
        }
        break;
      }
      case WeaponId.BOUNCE_HAMMER: {
        // Radial pinball shockwave smash
        this.paintRadius(cx, cy + 16, 118, p.team, p.inkType, dir);
        this.triggerInkExplosion(cx, cy + 10, p.team, 170, wp.specialKnockback, wp.specialDamage, p.id);
        break;
      }
      case WeaponId.ROLLER_DASH: {
        // Super rush roller wave
        p.vx = dir * 960;
        p.dashingTimer = 0.36;
        for (let k = 0; k < 3; k++) {
          this.paintRadius(cx + dir * (40 + k * 42), p.y + p.h, 58, p.team, p.inkType, dir);
        }
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === PlayerState.KO) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 165) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, dir > 0 ? -0.45 : Math.PI + 0.45, AttackKind.SPECIAL, true, CT_SLIDE | CT_HEAVY);
          }
        }
        break;
      }
      case WeaponId.GRAVITY_BRUSH: {
        // Anti-gravity upward lift wave
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === PlayerState.KO) continue;
          if (Math.hypot(tgt.x - p.x, tgt.y - p.y) < 280) {
            this.applyHit(p, tgt, wp.specialDamage, 880, -Math.PI * 0.5, AttackKind.SPECIAL, true, CT_UP | CT_AIR);
          }
        }
        this.paintRadius(cx, cy, 128, p.team, p.inkType, 0);
        this.events.push({ type: 'EXPLODE', x: cx, y: cy, team: p.team, inkType: p.inkType, amount: 150 });
        break;
      }
      case WeaponId.INK_GRAPPLE: {
        // Fire long grapple tether toward aim direction (locks onto enemy or wall!)
        const tx = cx + Math.cos(p.aimAngle) * 520;
        const ty = cy + Math.sin(p.aimAngle) * 520;
        p.grappleActive = true;
        p.grappleX = Math.max(54, Math.min(WORLD_WIDTH - 54, tx));
        p.grappleY = Math.max(54, Math.min(WORLD_HEIGHT - 54, ty));
        p.grappleTargetId = null;
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === PlayerState.KO) continue;
          const dist = Math.hypot(tgt.x + tgt.w / 2 - cx, tgt.y + tgt.h / 2 - cy);
          if (dist < 540) {
            const toAng = Math.atan2(tgt.y + tgt.h / 2 - cy, tgt.x + tgt.w / 2 - cx);
            const diff = Math.abs(Math.atan2(Math.sin(toAng - p.aimAngle), Math.cos(toAng - p.aimAngle)));
            if (diff < 0.45) {
              p.grappleTargetId = tgt.id;
              p.grappleX = tgt.x + tgt.w / 2;
              p.grappleY = tgt.y + tgt.h / 2;
              this.applyHit(p, tgt, wp.specialDamage, 380, toAng + Math.PI, AttackKind.SPECIAL, false, CT_GRAB);
              break;
            }
          }
        }
        break;
      }
      case WeaponId.PAINT_CANNON: {
        // Rocket mega-blob + massive recoil jump
        this.projectiles.push({
          id: this.nextProjectileId++, ownerId: p.id, team: p.team, inkType: p.inkType, weapon: p.weapon,
          x: cx, y: cy, vx: Math.cos(p.aimAngle) * 860, vy: Math.sin(p.aimAngle) * 860, radius: 26,
          damage: wp.specialDamage, knockback: wp.specialKnockback, life: 1.8, maxLife: 1.8, gravityScale: 0.45, isSpecial: true,
        });
        p.vx -= Math.cos(p.aimAngle) * 580;
        p.vy -= Math.sin(p.aimAngle) * 580;
        p.comboTags |= CT_RECOIL;
        break;
      }
      case WeaponId.SPIN_YOYO: {
        // Multi-hit tornado spin around player
        this.paintRadius(cx, cy, 130, p.team, p.inkType, dir);
        for (const tgt of this.players) {
          if (tgt.team === p.team || tgt.state === PlayerState.KO) continue;
          const dist = Math.hypot(tgt.x + tgt.w / 2 - cx, tgt.y + tgt.h / 2 - cy);
          if (dist < 175) {
            this.applyHit(p, tgt, wp.specialDamage, wp.specialKnockback, Math.atan2(tgt.y - cy, tgt.x - cx), AttackKind.SPECIAL, true, CT_AIR | CT_LIGHT);
          }
        }
        this.events.push({ type: 'MELEE', x: cx, y: cy, team: p.team, weapon: p.weapon, amount: 3 });
        break;
      }
    }
  }

  private triggerInkExplosion(x: number, y: number, team: Team, radius: number, knockback: number, damage: number, ownerId?: string): void {
    this.paintRadius(x, y, radius * 0.72, team, InkType.EXPLODE, 0);
    this.events.push({ type: 'EXPLODE', x, y, team, inkType: InkType.EXPLODE, amount: radius });
    const attacker = ownerId ? this.players.find(pl => pl.id === ownerId) ?? null : null;
    for (const tgt of this.players) {
      if (tgt.state === PlayerState.KO || (team !== Team.NEUTRAL && tgt.team === team)) continue;
      const dx = tgt.x + tgt.w * 0.5 - x;
      const dy = tgt.y + tgt.h * 0.5 - y;
      const dist = Math.hypot(dx, dy);
      if (dist < radius) {
        const ang = Math.atan2(dy - 24, dx);
        const falloff = 1 - dist / radius * 0.55;
        if (attacker) {
          this.applyHit(attacker, tgt, damage * falloff, knockback * falloff, ang, AttackKind.SPECIAL, true, CT_HEAVY);
        } else {
          tgt.hp = Math.max(0, tgt.hp - damage * falloff);
          this.enterRagdoll(tgt, Math.cos(ang) * knockback * falloff, Math.sin(ang) * knockback * falloff, 0.9);
          if (tgt.hp <= 0) this.triggerKO(null, tgt);
        }
      }
    }
  }

  applyHit(
    attacker: PlayerSim,
    victim: PlayerSim,
    baseDamage: number,
    baseKnockback: number,
    angle: number,
    _kind: AttackKind,
    forceRagdoll: boolean,
    tagBit: number
  ): void {
    if (victim.invulnTimer > 0 || victim.state === PlayerState.KO) return;

    // Damage scaling & infinite combo prevention
    victim.takenComboCount++;
    victim.takenComboTimer = 2.0;
    const scaling = Math.max(0.32, 1 - (victim.takenComboCount - 1) * 0.11);
    const dmg = Math.max(2, baseDamage * scaling);

    const modeCfg = GAME_MODES.find(m => m.id === this.modeId) ?? GAME_MODES[0];
    const kb = baseKnockback * modeCfg.knockbackMult * (1 + (1 - victim.hp / victim.maxHp) * 0.45);
    const ivx = Math.cos(angle) * kb;
    const ivy = Math.sin(angle) * kb - 160;

    victim.hp = Math.max(0, victim.hp - dmg);
    victim.hitFlash = 0.16;

    // Infinite breaker: after 8 hits, burst victim safely out with invuln
    if (victim.takenComboCount >= 8) {
      victim.invulnTimer = 0.7;
      victim.takenComboCount = 0;
      this.enterRagdoll(victim, ivx * 1.15, ivy - 220, 0.65);
    } else if (forceRagdoll || kb >= 620) {
      this.enterRagdoll(victim, ivx, ivy, 0.65 + Math.min(1.4, kb / 900));
    } else {
      victim.state = PlayerState.STAGGER;
      victim.stateTimer = 0.24;
      victim.vx = ivx;
      victim.vy = ivy;
    }

    // Attacker combo tracking
    attacker.comboCount++;
    attacker.comboDamage += dmg;
    const inkReward = Math.min(18, 4 + attacker.comboCount * 1.5);
    attacker.comboInkGain += inkReward;
    attacker.ink = Math.min(attacker.maxInk, attacker.ink + inkReward);
    attacker.comboTimer = 2.25;
    attacker.comboMult = Number((1 + Math.min(3.0, (attacker.comboCount - 1) * 0.25)).toFixed(2));
    attacker.comboTags |= tagBit;
    attacker.comboName = this.resolveComboName(attacker.comboTags, attacker.comboCount);
    attacker.lastHitTime = this.time;
    attacker.damageDealt += dmg;
    if (attacker.comboCount > attacker.maxCombo) attacker.maxCombo = attacker.comboCount;

    // Hit splash ink behind victim!
    this.paintRadius(victim.x + victim.w * 0.5, victim.y + victim.h * 0.5, 42, attacker.team, attacker.inkType, Math.sign(ivx));
    this.events.push({
      type: 'HIT',
      x: victim.x + victim.w * 0.5,
      y: victim.y + victim.h * 0.35,
      amount: Math.round(dmg),
      power: kb,
      team: attacker.team,
      playerId: attacker.id,
      targetId: victim.id,
      text: attacker.comboCount >= 2 ? `${attacker.comboCount} HIT · ${attacker.comboName}` : undefined,
    });

    if (victim.hp <= 0) {
      this.triggerKO(attacker, victim);
    }
  }

  private resolveComboName(tags: number, hits: number): string {
    if ((tags & CT_RECOIL) && (tags & CT_AIR)) return 'RECOIL FLY';
    if ((tags & CT_WALL) && (tags & (CT_HEAVY | CT_FLOOR))) return 'PINBALL RUSH';
    if ((tags & CT_SLIDE) && (tags & CT_GRAB)) return 'INK CRASH';
    if ((tags & CT_UP) && (tags & CT_AIR)) return 'AIR JUGGLE';
    if ((tags & CT_HEAVY) && (tags & CT_FLOOR)) return 'GROUND SLAM';
    if (hits >= 6) return 'FLUID FRENZY';
    if (hits >= 4) return 'SPLASH CHAIN';
    if (hits >= 2) return 'INK COMBO';
    return '';
  }

  private triggerKO(attacker: PlayerSim | null, victim: PlayerSim): void {
    victim.state = PlayerState.KO;
    victim.respawnTimer = 2.6;
    victim.deaths++;
    victim.hp = 0;
    victim.takenComboCount = 0;
    // Huge ink burst on KO!
    this.paintRadius(victim.x + victim.w / 2, victim.y + victim.h / 2, 130, attacker ? attacker.team : (victim.team === Team.ORANGE ? Team.BLUE : Team.ORANGE), attacker ? attacker.inkType : InkType.NORMAL, 0);
    if (attacker) {
      attacker.kos++;
      attacker.comboScore += 250;
      if (attacker.team === Team.ORANGE) this.orangeKos++;
      else if (attacker.team === Team.BLUE) this.blueKos++;
    } else {
      if (victim.team === Team.ORANGE) this.blueKos++;
      else this.orangeKos++;
    }
    this.events.push({
      type: 'KO',
      x: victim.x + victim.w / 2,
      y: victim.y + victim.h / 2,
      team: attacker ? attacker.team : Team.NEUTRAL,
      playerId: attacker?.id,
      targetId: victim.id,
      text: `${victim.name} KO`,
    });
  }

  private respawnPlayer(p: PlayerSim): void {
    const spawns = p.team === Team.ORANGE ? this.map.spawns.orange : this.map.spawns.blue;
    const sp = spawns[p.slot % spawns.length];
    p.x = sp.x;
    p.y = sp.y;
    p.vx = 0;
    p.vy = 0;
    p.hp = p.maxHp;
    p.ink = p.maxInk;
    p.state = PlayerState.NORMAL;
    p.invulnTimer = 1.6;
    p.takenComboCount = 0;
    p.ragdollNodes = createRagdollNodes(sp.x + p.w / 2, sp.y + p.h / 2);
  }

  private resolvePlayerCollisions(): void {
    for (let i = 0; i < this.players.length; i++) {
      const a = this.players[i];
      if (a.state === PlayerState.KO) continue;
      for (let j = i + 1; j < this.players.length; j++) {
        const b = this.players[j];
        if (b.state === PlayerState.KO) continue;
        const dx = (b.x + b.w / 2) - (a.x + a.w / 2);
        const dy = (b.y + b.h / 2) - (a.y + a.h / 2);
        const dist = Math.hypot(dx, dy);
        const minDist = 36;
        if (dist < minDist && dist > 0.01) {
          const nx = dx / dist;
          const ny = dy / dist;
          const push = (minDist - dist) * 0.5;
          a.x -= nx * push;
          b.x += nx * push;
          // Bowling collision if one player is a high-speed ragdoll!
          if (a.state === PlayerState.RAGDOLL && Math.hypot(a.vx, a.vy) > 650 && b.team !== a.team) {
            this.applyHit(a, b, 10, 650, Math.atan2(ny, nx), AttackKind.HEAVY, true, CT_WALL);
          } else if (b.state === PlayerState.RAGDOLL && Math.hypot(b.vx, b.vy) > 650 && b.team !== a.team) {
            this.applyHit(b, a, 10, 650, Math.atan2(-ny, -nx), AttackKind.HEAVY, true, CT_WALL);
          }
        }
      }
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];
      proj.life -= dt;
      proj.vy += GRAVITY * proj.gravityScale * dt;
      proj.x += proj.vx * dt;
      proj.y += proj.vy * dt;

      let remove = proj.life <= 0;
      const owner = this.players.find(pl => pl.id === proj.ownerId) ?? null;

      // Hit players
      if (!remove) {
        for (const tgt of this.players) {
          if (tgt.state === PlayerState.KO || tgt.team === proj.team) continue;
          if (proj.x + proj.radius > tgt.x && proj.x - proj.radius < tgt.x + tgt.w && proj.y + proj.radius > tgt.y && proj.y - proj.radius < tgt.y + tgt.h) {
            const ang = Math.atan2(proj.vy, proj.vx);
            if (owner) {
              this.applyHit(owner, tgt, proj.damage, proj.knockback, ang, AttackKind.SHOOT, proj.isSpecial || proj.weapon === WeaponId.PAINT_CANNON, CT_LIGHT);
            }
            if (proj.inkType === InkType.EXPLODE || proj.weapon === WeaponId.PAINT_CANNON) {
              this.triggerInkExplosion(proj.x, proj.y, proj.team, 120, proj.knockback * 1.1, proj.damage * 0.6, proj.ownerId);
            }
            remove = true;
            break;
          }
        }
      }

      // Hit platforms -> paint ink cells + splash particles
      if (!remove) {
        for (let pi = 0; pi < this.platforms.length; pi++) {
          const plat = this.platforms[pi];
          if (!plat.solid) continue;
          if (proj.x + proj.radius > plat.x && proj.x - proj.radius < plat.x + plat.def.w && proj.y + proj.radius > plat.y && proj.y - proj.radius < plat.y + plat.def.h) {
            const r = proj.isSpecial ? 78 : (proj.weapon === WeaponId.PAINT_CANNON ? 74 : (proj.weapon === WeaponId.ROLLER_DASH ? 54 : 46));
            const count = this.paintRadius(proj.x, proj.y, r, proj.team, proj.inkType, Math.sign(proj.vx));
            if (owner) owner.paintCount += count;
            if (proj.weapon === WeaponId.PAINT_CANNON || proj.isSpecial && proj.weapon === WeaponId.BOUNCE_HAMMER) {
              this.triggerInkExplosion(proj.x, proj.y, proj.team, 130, 740, proj.damage * 0.65, proj.ownerId);
            } else {
              this.events.push({ type: 'SPLASH', x: proj.x, y: proj.y, team: proj.team, inkType: proj.inkType, amount: 7 });
            }
            remove = true;
            break;
          }
        }
      }

      if (proj.x < 20 || proj.x > WORLD_WIDTH - 20 || proj.y < 20 || proj.y > WORLD_HEIGHT - 20) {
        remove = true;
      }

      if (remove) {
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateDomination(dt: number): void {
    const domZone = this.map.gimmicks.find(g => g.kind === 'DOMINATION');
    if (!domZone) return;
    let orangeIn = 0;
    let blueIn = 0;
    for (const p of this.players) {
      if (p.state === PlayerState.KO) continue;
      const cx = p.x + p.w * 0.5;
      const cy = p.y + p.h * 0.5;
      if (cx >= domZone.x && cx <= domZone.x + domZone.w && cy >= domZone.y && cy <= domZone.y + domZone.h) {
        if (p.team === Team.ORANGE) orangeIn++;
        else if (p.team === Team.BLUE) blueIn++;
      }
    }
    const diff = orangeIn - blueIn;
    if (diff !== 0) {
      this.domProgress = Math.max(-100, Math.min(100, this.domProgress + diff * 26 * dt));
    }
    if (this.domProgress >= 100) this.domOwner = Team.ORANGE;
    else if (this.domProgress <= -100) this.domOwner = Team.BLUE;

    if (this.domOwner === Team.ORANGE) this.orangeDomPoints += dt * 4.5;
    else if (this.domOwner === Team.BLUE) this.blueDomPoints += dt * 4.5;

    if (this.orangeDomPoints >= 100 || this.blueDomPoints >= 100) {
      this.matchEnded = true;
      this.matchActive = false;
      this.events.push({ type: 'MATCH_END', x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 });
    }
  }

  buildSummary(): MatchSummary {
    const turf = this.getTurfRatios();
    let orangeScore = Math.round(turf.orange * 10);
    let blueScore = Math.round(turf.blue * 10);
    if (this.modeId === GameModeId.COMBO_ARENA) {
      orangeScore = this.players.filter(p => p.team === Team.ORANGE).reduce((s, p) => s + p.comboScore, 0);
      blueScore = this.players.filter(p => p.team === Team.BLUE).reduce((s, p) => s + p.comboScore, 0);
    } else if (this.modeId === GameModeId.RAGDOLL_MAYHEM) {
      orangeScore = this.orangeKos;
      blueScore = this.blueKos;
    } else if (this.modeId === GameModeId.INK_DOMINATION) {
      orangeScore = Math.round(this.orangeDomPoints);
      blueScore = Math.round(this.blueDomPoints);
    }

    const winner = orangeScore > blueScore ? Team.ORANGE : (blueScore > orangeScore ? Team.BLUE : Team.NEUTRAL);
    const sorted = [...this.players].sort((a, b) => (b.damageDealt + b.kos * 140 + b.paintCount * 2) - (a.damageDealt + a.kos * 140 + a.paintCount * 2));
    const mvp = sorted[0];

    return {
      winner,
      mode: this.modeId,
      map: this.mapId,
      orangeTurf: Number(turf.orange.toFixed(1)),
      blueTurf: Number(turf.blue.toFixed(1)),
      orangeScore,
      blueScore,
      orangeKos: this.orangeKos,
      blueKos: this.blueKos,
      mvpId: mvp?.id ?? '',
      mvpName: mvp?.name ?? '-',
      players: this.players.map(p => ({
        id: p.id, name: p.name, team: p.team, weapon: p.weapon, inkType: p.inkType, isBot: p.isBot,
        kos: p.kos, deaths: p.deaths, maxCombo: p.maxCombo,
        damageDealt: Math.round(p.damageDealt), paintCount: p.paintCount, comboScore: p.comboScore,
      })),
    };
  }

  private aabbOverlap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number): boolean {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
}
