import { io, Socket } from 'socket.io-client';
import { clearBotCache, computeCpuInput } from './ai';
import { gameAudio } from './audio';
import { DEFAULT_KEYBINDS } from './config';
import { CUSTOM_MAP_LIMITS, validateCustomMap } from './customMaps';
import {
  buildPilotHudInfo,
  canPlaceDevice,
  createDevice,
  DEVICE_LIMITS,
  DEVICES_BY_TYPE,
  findNearbyControlCore,
  getDeviceWorldTransform,
  snapWorldToAsteroidSurface,
} from './devices';
import { computePolygonInertia, createIrregularPolygon, splitAsteroidIntoFragments } from './geometry';
import { makeAsteroid } from './maps';
import { MATERIALS } from './materials';
import { applyWorldDelta, WorldDeltaPacket } from './netProtocol';
import { RagdollManager } from './ragdoll';
import { ReplayRecorder } from './replay';
import { GameRenderer } from './renderer';
import {
  createEmptyInput,
  createWorld,
  findOrbitCandidate,
  FIXED_DT,
  MAX_PLAYERS,
  spawnSupplyItem,
  stepWorld,
  triggerDisasterNow,
} from './sim';
import { getSessionToken } from './storage';
import {
  AsteroidDevice,
  AsteroidKind,
  AsteroidMaterial,
  AsteroidState,
  BestMomentClip,
  CustomMapData,
  DeviceType,
  DisasterKind,
  GameSettings,
  HudSnapshot,
  InputState,
  MatchConfig,
  PLAYER_COLORS,
  ReplayFrame,
  RoomSnapshot,
  SandboxTool,
  SimEvent,
  SpecialKoType,
  SupplyItemType,
  WeaponId,
  WorldState,
} from './types';
import { WEAPONS_BY_ID } from './weapons';

export type SandboxSpawnKind =
  | 'rock'
  | 'iron'
  | 'ice'
  | 'crystal'
  | 'uranium'
  | 'antigravity'
  | 'dark_matter'
  | 'hollow'
  | 'blackhole'
  | 'whitehole'
  | 'wormhole'
  | 'star'
  | 'item'
  | 'cpu'
  | 'dummy';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchEnded: (winnerId: string | null, localStats: { kos: number; deaths: number; won: boolean; playSeconds: number }) => void;
  onRoomUpdate?: (room: RoomSnapshot | null) => void;
  onConnectionChange?: (status: 'offline' | 'connected' | 'reconnecting' | 'disconnected', ping: number) => void;
  onSpecialKo?: (weaponId: WeaponId, specialKos: SpecialKoType[], chainCount: number, distance: number) => void;
  onSandboxSelect?: (asteroid: AsteroidState | null) => void;
  onOrbitLap?: () => void;
  onLongRangeMeteorKo?: () => void;
}

export class GameEngine {
  private canvas: HTMLCanvasElement;
  private renderer: GameRenderer;
  private ragdolls: RagdollManager;
  private settings: GameSettings;
  private callbacks: EngineCallbacks;

  private world: WorldState | null = null;
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accum = 0;
  private hudTimer = 0;
  private localId = 'local_player';
  private isTitleDemo = false;
  private isOnline = false;
  private matchStartTime = 0;

  // Input state
  private keys = new Set<string>();
  private mouseX = 0;
  private mouseY = 0;
  private mouseDownLeft = false;
  private mouseDownRight = false;
  private pendingJump = false;
  private pendingDash = false;
  private pendingSkill = false;
  private pendingToggleAdhesion = false;
  private pendingOrbitToggle = false;
  private pendingEmergencyThrust = false;
  private pendingPilotToggle = false;
  private pendingPlaceDevice = false;
  private pendingCycleDeviceSlot = false;
  private pendingToggleDeviceActive = false;
  private placeAngleOffset = 0;
  private inputSeq = 0;
  private fps = 60;

  // Touch input state
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchAimAngle: number | null = null;
  private touchFire = false;
  private touchSkill = false;
  private touchSurfaceGrab = false;
  private touchPilotThrust = 0;
  private touchPilotTurn = 0;
  private touchPilotBrake = false;

  // Replay & v1.3 banners
  private replayRecorder = new ReplayRecorder();
  private specialKoBanner: { label: string; sub: string; color: string; ttl: number } | null = null;
  private recentChainCount = 0;
  private recentChainTimer = 0;

  // Sandbox state
  private sandboxTool: SandboxTool = 'select';
  private sandboxDeviceType: DeviceType = 'thruster';
  private sandboxSelectedId: string | null = null;
  private sandboxDragging = false;
  private sandboxOrbitAnchorId: string | null = null;
  private sandboxStepQueued = false;

  // Networking
  private socket: Socket | null = null;
  private roomCode: string | null = null;
  private ping = 0;
  private pingTimer: number | null = null;
  private connectionStatus: 'offline' | 'connected' | 'reconnecting' | 'disconnected' = 'offline';
  private onlineInputTimer = 0;
  private lastSentInput: InputState | null = null;

  // Kill feed
  private killFeed: Array<{ id: string; text: string; color: string; ttl: number }> = [];
  private endedFired = false;

  // Bound listeners
  private onKeyDownBound: (e: KeyboardEvent) => void;
  private onKeyUpBound: (e: KeyboardEvent) => void;
  private onMouseMoveBound: (e: MouseEvent) => void;
  private onMouseDownBound: (e: MouseEvent) => void;
  private onMouseUpBound: (e: MouseEvent) => void;
  private onContextMenuBound: (e: MouseEvent) => void;
  private onResizeBound: () => void;

  constructor(canvas: HTMLCanvasElement, settings: GameSettings, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    this.settings = settings;
    this.callbacks = callbacks;
    this.renderer = new GameRenderer(canvas);
    this.ragdolls = new RagdollManager();
    this.ragdolls.setMaxRagdolls(settings.quality === 'POTATO' ? 2 : settings.quality === 'LOW' ? 4 : 6);
    gameAudio.applySettings(settings);

    this.onKeyDownBound = this.onKeyDown.bind(this);
    this.onKeyUpBound = this.onKeyUp.bind(this);
    this.onMouseMoveBound = this.onMouseMove.bind(this);
    this.onMouseDownBound = this.onMouseDown.bind(this);
    this.onMouseUpBound = this.onMouseUp.bind(this);
    this.onContextMenuBound = (e: MouseEvent) => e.preventDefault();
    this.onResizeBound = this.handleResize.bind(this);

    window.addEventListener('keydown', this.onKeyDownBound);
    window.addEventListener('keyup', this.onKeyUpBound);
    canvas.addEventListener('mousemove', this.onMouseMoveBound);
    canvas.addEventListener('mousedown', this.onMouseDownBound);
    window.addEventListener('mouseup', this.onMouseUpBound);
    canvas.addEventListener('contextmenu', this.onContextMenuBound);
    window.addEventListener('resize', this.onResizeBound);

    this.handleResize();
    this.startLoop();
  }

  public updateSettings(settings: GameSettings) {
    this.settings = settings;
    if (settings.controlMode === 'desktop') {
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchAimAngle = null;
      this.touchFire = false;
      this.touchSkill = false;
      this.touchPilotThrust = 0;
      this.touchPilotTurn = 0;
      this.touchPilotBrake = false;
    }
    gameAudio.applySettings(settings);
    this.replayRecorder.setEnabled(settings.replayEnabled !== false);
    this.ragdolls.setMaxRagdolls(settings.quality === 'POTATO' ? 2 : settings.quality === 'LOW' ? 4 : 6);
    this.handleResize();
  }

  public handleResize() {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = rect?.width || window.innerWidth;
    const h = rect?.height || window.innerHeight;
    this.renderer.resize(w, h, this.settings);
  }

  public startTitleDemo() {
    this.isTitleDemo = true;
    this.isOnline = false;
    this.endedFired = false;
    this.killFeed = [];
    this.ragdolls.clear();
    clearBotCache();
    this.localId = 'demo_none';
    this.world = createWorld(
      {
        mode: 'free',
        mapId: 'orbital',
        maxPlayers: 5,
        cpuFill: true,
        cpuDifficulty: 'normal',
        disastersEnabled: false,
        trainingNoCooldown: false,
        trainingCpuCount: 5,
      },
      [
        { id: 'd1', name: 'NOVA', color: '#38BDF8', weaponId: 'rocket', isCpu: true, difficulty: 'normal' },
        { id: 'd2', name: 'ORION', color: '#F97316', weaponId: 'crescent', isCpu: true, difficulty: 'normal' },
        { id: 'd3', name: 'VEGA', color: '#A78BFA', weaponId: 'blackhole', isCpu: true, difficulty: 'normal' },
        { id: 'd4', name: 'LYRA', color: '#34D399', weaponId: 'comet', isCpu: true, difficulty: 'normal' },
        { id: 'd5', name: 'SOL', color: '#FACC15', weaponId: 'solar', isCpu: true, difficulty: 'normal' },
      ]
    );
    this.world.phase = 'PLAYING';
  }

  public startOfflineMatch(
    config: MatchConfig,
    playerName: string,
    playerColor: string,
    weaponId: WeaponId
  ) {
    gameAudio.unlock();
    this.isTitleDemo = false;
    this.isOnline = false;
    this.connectionStatus = 'offline';
    this.endedFired = false;
    this.killFeed = [];
    this.specialKoBanner = null;
    this.recentChainCount = 0;
    this.recentChainTimer = 0;
    this.sandboxSelectedId = null;
    this.sandboxOrbitAnchorId = null;
    this.sandboxTool = 'select';
    this.replayRecorder.setEnabled(this.settings.replayEnabled !== false);
    this.replayRecorder.reset();
    this.ragdolls.clear();
    clearBotCache();
    this.localId = 'local_player';
    this.matchStartTime = Date.now();

    const roster: Array<{
      id: string;
      name: string;
      color: string;
      weaponId: WeaponId;
      isCpu: boolean;
      difficulty: MatchConfig['cpuDifficulty'];
    }> = [
      {
        id: this.localId,
        name: playerName || 'PILOT',
        color: playerColor || PLAYER_COLORS[0],
        weaponId: config.mode === 'meteor_ball' ? 'space_bat' : weaponId,
        isCpu: false,
        difficulty: config.cpuDifficulty,
      },
    ];

    const cpuTotal =
      config.mode === 'sandbox'
        ? 1
        : config.mode === 'tutorial'
          ? 1
          : config.mode === 'training'
            ? Math.max(0, Math.min(4, config.trainingCpuCount))
            : config.cpuFill
              ? Math.max(1, Math.min(MAX_PLAYERS - 1, config.maxPlayers - 1))
              : 1;

    const allWeapons = Object.keys(WEAPONS_BY_ID) as WeaponId[];
    for (let i = 0; i < cpuTotal; i++) {
      roster.push({
        id: config.mode === 'tutorial' ? 'tut_bot' : `cpu_${i + 1}`,
        name: config.mode === 'tutorial' ? 'ダミー' : `BOT-${i + 1}`,
        color: PLAYER_COLORS[(i + 1) % PLAYER_COLORS.length],
        weaponId:
          config.mode === 'meteor_ball'
            ? 'space_bat'
            : config.mode === 'tutorial'
              ? 'rocket'
              : allWeapons[(i * 3 + 1) % allWeapons.length],
        isCpu: true,
        difficulty: config.mode === 'tutorial' ? 'easy' : config.cpuDifficulty,
      });
    }

    this.world = createWorld(config, roster);
    this.ragdolls.syncAsteroids(this.world.asteroids);
    this.emitHud();
  }

  public setTrainingNoCooldown(enabled: boolean) {
    if (this.world && !this.isOnline && this.world.config.mode === 'training') {
      this.world.config.trainingNoCooldown = enabled;
    }
  }

  public setTrainingWeapon(weaponId: WeaponId) {
    if (
      this.world &&
      !this.isOnline &&
      (this.world.config.mode === 'training' || this.world.config.mode === 'sandbox')
    ) {
      const lp = this.world.players.find((p) => p.id === this.localId);
      if (lp) {
        lp.weaponId = weaponId;
        lp.skillMaxCooldown = WEAPONS_BY_ID[weaponId].skillCooldown;
        lp.skillCooldown = 0;
        lp.solarHeat = 0;
        lp.observationTimer = 0;
        lp.observationEmpowered = false;
      }
    }
  }

  public getBestClip(): BestMomentClip | null {
    return this.replayRecorder.getBestClip();
  }

  public renderReplayFrame(frame: ReplayFrame, focusPlayerId: string | null) {
    this.renderer.renderReplayFrame(frame, focusPlayerId);
  }

  // --- Sandbox API ---
  public setSandboxTool(tool: SandboxTool) {
    this.sandboxTool = tool;
    this.sandboxOrbitAnchorId = null;
  }

  public getSandboxTool(): SandboxTool {
    return this.sandboxTool;
  }

  public setSandboxDeviceType(type: DeviceType) {
    this.sandboxDeviceType = type;
  }

  public sandboxSetDeviceFlags(patch: {
    infiniteFuel?: boolean;
    infiniteEnergy?: boolean;
    deviceInvincible?: boolean;
  }) {
    if (!this.world?.config.sandbox) return;
    if (patch.infiniteFuel !== undefined) this.world.sandboxInfiniteFuel = patch.infiniteFuel;
    if (patch.infiniteEnergy !== undefined) this.world.sandboxInfiniteEnergy = patch.infiniteEnergy;
    if (patch.deviceInvincible !== undefined) this.world.sandboxDeviceInvincible = patch.deviceInvincible;
    this.emitHud();
  }

  public sandboxGiveDeviceCapsule(type?: DeviceType) {
    if (!this.world?.config.sandbox) return;
    const lp = this.world.players.find((p) => p.id === this.localId);
    if (!lp) return;
    if (!lp.deviceInventory) lp.deviceInventory = [];
    if (lp.deviceInventory.length >= DEVICE_LIMITS.maxInventory) {
      lp.deviceInventory.shift();
    }
    lp.deviceInventory.push(type ?? this.sandboxDeviceType);
    lp.selectedDeviceSlot = lp.deviceInventory.length - 1;
    this.emitHud();
  }

  public sandboxSetPaused(paused: boolean) {
    if (this.world?.config.sandbox) {
      this.world.sandboxPaused = paused;
      this.emitHud();
    }
  }

  public sandboxStepOnce() {
    if (this.world?.config.sandbox) {
      this.world.sandboxPaused = true;
      this.sandboxStepQueued = true;
    }
  }

  public sandboxSetTimeScale(scale: number) {
    if (this.world?.config.sandbox) {
      this.world.sandboxTimeScale = Math.max(0.1, Math.min(3, scale));
      this.emitHud();
    }
  }

  public sandboxToggleOob(enabled: boolean) {
    if (this.world?.config.sandbox) {
      this.world.config.sandboxOutOfBounds = enabled;
    }
  }

  public sandboxTriggerDisaster(kind: DisasterKind) {
    if (!this.world?.config.sandbox) return;
    const evs: SimEvent[] = [];
    triggerDisasterNow(this.world, kind, evs);
    if (evs.length > 0) this.handleEvents(evs);
  }

  public sandboxSpawn(kind: SandboxSpawnKind, itemType?: SupplyItemType) {
    if (!this.world?.config.sandbox) return;
    const lp = this.world.players.find((p) => p.id === this.localId);
    const sx = lp ? lp.x + Math.cos(lp.aimAngle) * 190 : 0;
    const sy = lp ? lp.y + Math.sin(lp.aimAngle) * 190 : 0;
    const id = `sb_${this.world.nextEntityId++}`;

    if (kind === 'item') {
      spawnSupplyItem(this.world, itemType, sx, sy, true);
      return;
    }
    if (kind === 'star') {
      if (!this.world.stars) this.world.stars = [];
      if (this.world.stars.length < 4) {
        this.world.stars.push({
          id,
          x: sx,
          y: sy,
          radius: 90,
          intensity: 1,
          gravityStrength: 220,
          color: this.world.stars.length % 2 === 0 ? '#FDE047' : '#93C5FD',
        });
      }
      return;
    }
    if (kind === 'blackhole') {
      this.world.fields.push({
        id,
        kind: 'disaster_black_hole',
        ownerId: null,
        x: sx,
        y: sy,
        radius: 300,
        strength: 420,
        damage: 8,
        ttl: 25,
        maxTtl: 25,
        color: '#A855F7',
      });
      return;
    }
    if (kind === 'whitehole') {
      this.world.fields.push({
        id,
        kind: 'repulsion_field',
        ownerId: null,
        x: sx,
        y: sy,
        radius: 260,
        strength: 560,
        damage: 0,
        ttl: 12,
        maxTtl: 12,
        color: '#38BDF8',
      });
      return;
    }
    if (kind === 'wormhole') {
      this.world.portals.push({
        id,
        ownerId: this.localId,
        ax: sx,
        ay: sy,
        anx: 0,
        any: -1,
        bx: sx + 320,
        by: sy - 100,
        bnx: 0,
        bny: 1,
        radius: 34,
        ttl: 30,
        maxTtl: 30,
      });
      return;
    }
    if (kind === 'cpu' || kind === 'dummy') {
      if (this.world.players.length >= MAX_PLAYERS) return;
      const allW = Object.keys(WEAPONS_BY_ID) as WeaponId[];
      this.world.players.push({
        id,
        name: kind === 'dummy' ? 'DUMMY' : `BOT-${this.world.players.length}`,
        color: PLAYER_COLORS[this.world.players.length % PLAYER_COLORS.length],
        isCpu: kind === 'cpu',
        difficulty: this.world.config.cpuDifficulty,
        weaponId: allW[this.world.players.length % allW.length],
        x: sx,
        y: sy,
        vx: 0,
        vy: 0,
        angle: 0,
        aimAngle: 0,
        facing: 1,
        moveState: 'FREE_SPACE',
        adhesionOn: true,
        attachedAsteroidId: null,
        attachedEdgeIndex: -1,
        edgeDist: 0,
        edgeLockTimer: 0,
        lockedFromEdge: -1,
        normalX: 0,
        normalY: -1,
        detachCooldown: 0,
        grounded: false,
        orbitAsteroidId: null,
        orbitRadius: 0,
        orbitDir: 1,
        orbitAngle: 0,
        orbitSpeed: 0,
        orbitCooldown: 0,
        hp: 100,
        maxHp: 100,
        kos: 0,
        deaths: 0,
        lives: 99,
        damageDealt: 0,
        eliminated: false,
        lastAttackerId: null,
        lastHitAt: 0,
        respawnTimer: 0,
        invulnTimer: 0.4,
        fireCooldown: 0,
        skillCooldown: 0,
        skillMaxCooldown: 5,
        dashCooldown: 0,
        dashTimer: 0,
        boostTimer: 0,
        solarHeat: 0,
        slowTimer: 0,
        portalBoostTimer: 0,
        portalCooldown: 0,
        meteorChargeTimer: 0,
        meteorDashDirX: 0,
        meteorDashDirY: 0,
        cometDashTimer: 0,
        hammerSwingTimer: 0,
        hammerSwingAngle: 0,
        satX: sx,
        satY: sy,
        satOrbitAngle: 0,
        satTargetAsteroidId: null,
        satControlTimer: 0,
        satAutoFireCooldown: 0,
        ragdollTimer: 0,
        ragdollSeverity: 'none',
        ragdollSpin: 0,
        walkPhase: 0,
        afterimageTimer: 0,
        hitFlashTimer: 0,
        lastInputSeq: 0,
        connected: true,
        buffs: {},
      });
      return;
    }

    // Spawn asteroid by material/kind
    if (this.world.asteroids.length >= CUSTOM_MAP_LIMITS.maxAsteroids) return;
    const radius = kind === 'hollow' ? 190 : kind === 'rock' ? 72 : 68;
    const sides = kind === 'hollow' ? 14 : 9;
    const astKind: AsteroidKind =
      kind === 'iron'
        ? 'heavy'
        : kind === 'ice'
          ? 'ice'
          : kind === 'crystal'
            ? 'crystal'
            : kind === 'uranium'
              ? 'uranium'
              : kind === 'antigravity'
                ? 'antigravity'
                : kind === 'dark_matter'
                  ? 'dark_matter'
                  : kind === 'hollow'
                    ? 'hollow'
                    : 'destructible';
    const mat: AsteroidMaterial = kind === 'rock' ? 'rock' : kind;
    const verts = createIrregularPolygon(radius, sides, 0.08, Math.floor(Math.random() * 99999));
    const ast = makeAsteroid(id, astKind, sx, sy, verts, {
      material: mat,
      knockable: kind !== 'hollow',
      isHollow: kind === 'hollow',
      innerRadius: kind === 'hollow' ? 124 : undefined,
      hollowEntranceAngles: kind === 'hollow' ? [0, Math.PI] : undefined,
    });
    this.world.asteroids.push(ast);
    this.sandboxSelectedId = ast.id;
    this.callbacks.onSandboxSelect?.({ ...ast });
  }

  public sandboxEditAsteroid(
    id: string,
    patch: Partial<
      Pick<
        AsteroidState,
        'mass' | 'hp' | 'maxHp' | 'friction' | 'restitution' | 'omega' | 'vx' | 'vy' | 'material' | 'breakable' | 'attachable' | 'frozen'
      >
    > & { radius?: number }
  ) {
    if (!this.world?.config.sandbox) return;
    const ast = this.world.asteroids.find((a) => a.id === id);
    if (!ast) return;

    if (patch.radius !== undefined) {
      const clampedR = Math.max(24, Math.min(340, patch.radius));
      const scale = clampedR / Math.max(1, ast.radius);
      ast.localVertices = ast.localVertices.map((v) => ({ x: v.x * scale, y: v.y * scale }));
      ast.radius = clampedR;
      if (ast.isHollow && ast.innerRadius) ast.innerRadius *= scale;
    }
    if (patch.mass !== undefined) {
      ast.mass = Math.max(0.5, Math.min(400, patch.mass));
      ast.inertia = computePolygonInertia(ast.localVertices, ast.mass);
    }
    if (patch.maxHp !== undefined) {
      ast.maxHp = Math.max(10, Math.min(10000, patch.maxHp));
      ast.hp = Math.min(ast.hp, ast.maxHp);
    }
    if (patch.hp !== undefined) ast.hp = Math.max(1, Math.min(ast.maxHp || 10000, patch.hp));
    if (patch.friction !== undefined) ast.friction = Math.max(0, Math.min(1, patch.friction));
    if (patch.restitution !== undefined) ast.restitution = Math.max(0, Math.min(1.5, patch.restitution));
    if (patch.omega !== undefined) ast.omega = Math.max(-5, Math.min(5, patch.omega));
    if (patch.vx !== undefined) ast.vx = Math.max(-900, Math.min(900, patch.vx));
    if (patch.vy !== undefined) ast.vy = Math.max(-900, Math.min(900, patch.vy));
    if (patch.material && MATERIALS[patch.material]) {
      ast.material = patch.material;
      ast.color = MATERIALS[patch.material].color;
      ast.rimColor = MATERIALS[patch.material].rimColor;
    }
    if (patch.breakable !== undefined) ast.breakable = patch.breakable;
    if (patch.attachable !== undefined) ast.attachable = patch.attachable;
    if (patch.frozen !== undefined) ast.frozen = patch.frozen;

    this.callbacks.onSandboxSelect?.({ ...ast });
  }

  public sandboxPlayerAction(
    action: 'invincible' | 'noCooldown' | 'setHp' | 'respawn' | 'removeCpu' | 'clearItems',
    value?: number | boolean
  ) {
    if (!this.world?.config.sandbox) return;
    const lp = this.world.players.find((p) => p.id === this.localId);
    if (action === 'invincible' && lp) lp.invincible = Boolean(value);
    if (action === 'noCooldown') this.world.config.trainingNoCooldown = Boolean(value);
    if (action === 'setHp' && lp && typeof value === 'number') {
      lp.hp = Math.max(1, Math.min(lp.maxHp, Math.round(value)));
    }
    if (action === 'respawn' && lp) {
      lp.hp = lp.maxHp;
      lp.x = 0;
      lp.y = 0;
      lp.vx = 0;
      lp.vy = 0;
      lp.ragdollTimer = 0;
      lp.moveState = 'FREE_SPACE';
      lp.respawnTimer = 0;
    }
    if (action === 'removeCpu') {
      const idx = this.world.players.findIndex((p) => p.id !== this.localId);
      if (idx >= 0) this.world.players.splice(idx, 1);
    }
    if (action === 'clearItems') {
      this.world.items = [];
    }
  }

  public exportSandboxToCustomMap(name: string, author: string): { ok: boolean; map?: CustomMapData; errors: string[] } {
    if (!this.world) return { ok: false, errors: ['ワールドが存在しません。'] };
    const raw: CustomMapData = {
      id: `cmap_${Date.now().toString(36)}`,
      name: (name || 'SANDBOX MAP').slice(0, 40),
      author: (author || 'PILOT').slice(0, 24),
      background: 'deep_space',
      boundsRadius: Math.max(1000, Math.min(2600, Math.round(this.world.boundsRadius))),
      stars: (this.world.stars ?? []).slice(0, CUSTOM_MAP_LIMITS.maxStars).map((s) => ({ ...s })),
      asteroids: this.world.asteroids.slice(0, CUSTOM_MAP_LIMITS.maxAsteroids).map((a) => ({
        id: a.id,
        x: Math.round(a.x),
        y: Math.round(a.y),
        radius: Math.round(a.radius),
        sides: Math.max(4, Math.min(18, a.localVertices.length)),
        angle: Math.round(a.angle * 1000) / 1000,
        omega: Math.round(a.omega * 1000) / 1000,
        vx: Math.round(a.vx),
        vy: Math.round(a.vy),
        mass: Math.max(0.5, Math.min(400, Math.round((a.mass ?? 10) * 10) / 10)),
        hp: Math.max(10, Math.min(10000, Math.round(a.hp))),
        maxHp: Math.max(10, Math.min(10000, Math.round(a.maxHp || 100))),
        friction: Math.max(0, Math.min(1, a.friction ?? 0.5)),
        restitution: Math.max(0, Math.min(1.5, a.restitution ?? 0.35)),
        material: a.material ?? 'rock',
        breakable: a.breakable !== false,
        attachable: a.attachable !== false,
        frozen: Boolean(a.frozen),
        isHollow: Boolean(a.isHollow),
      })),
      spawns: [
        { x: -320, y: -220 },
        { x: 320, y: -220 },
        { x: -320, y: 220 },
        { x: 320, y: 220 },
      ],
      gravityWells: [],
      disastersEnabled: this.world.config.disastersEnabled,
      itemsEnabled: this.world.config.itemsEnabled !== false,
      enabledDisasters: ['meteor_shower', 'solar_storm', 'zero_gravity', 'crystal_rain'],
      devices: (this.world.devices ?? []).slice(0, DEVICE_LIMITS.maxTotalDevices).map((d) => ({
        id: d.id,
        type: d.type,
        asteroidId: d.asteroidId,
        localX: Math.round(d.localX * 10) / 10,
        localY: Math.round(d.localY * 10) / 10,
        localAngle: Math.round(d.localAngle * 1000) / 1000,
        active: d.active,
        gravityMode: d.gravityMode,
        gyroMode: d.gyroMode,
      })),
      updatedAt: Date.now(),
    };
    const res = validateCustomMap(raw);
    return res.ok ? { ok: true, map: res.map, errors: [] } : { ok: false, errors: [res.error] };
  }

  /** Online multiplayer Socket.IO setup */
  public connectSocket(): Socket {
    if (this.socket && this.socket.connected) return this.socket;
    if (this.socket) {
      this.socket.connect();
      return this.socket;
    }

    const socket = io({
      transports: ['websocket', 'polling'],
      upgrade: true,
      reconnection: true,
      reconnectionAttempts: 12,
      reconnectionDelay: 600,
    });
    this.socket = socket;

    socket.on('connect', () => {
      this.connectionStatus = 'connected';
      this.callbacks.onConnectionChange?.('connected', this.ping);
      if (this.roomCode) {
        socket.emit(
          'room:reconnect',
          { code: this.roomCode, sessionToken: getSessionToken() },
          (res: { ok?: boolean; playerId?: string; room?: RoomSnapshot; world?: WorldState }) => {
            if (res?.ok && res.playerId) {
              this.localId = res.playerId;
              if (res.room) this.callbacks.onRoomUpdate?.(res.room);
              if (res.world) {
                this.world = res.world;
                this.isOnline = true;
                this.isTitleDemo = false;
                this.lastSentInput = null;
              }
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      this.connectionStatus = this.roomCode ? 'reconnecting' : 'disconnected';
      this.callbacks.onConnectionChange?.(this.connectionStatus, this.ping);
    });

    socket.io.on('reconnect_attempt', () => {
      this.connectionStatus = 'reconnecting';
      this.callbacks.onConnectionChange?.('reconnecting', this.ping);
    });

    socket.on('net:pong', (sentAt: number) => {
      this.ping = Math.max(0, Math.round(Date.now() - sentAt));
      this.callbacks.onConnectionChange?.(this.connectionStatus, this.ping);
    });

    socket.on('room:updated', (room: RoomSnapshot) => {
      this.callbacks.onRoomUpdate?.(room);
    });

    socket.on('match:started', (payload: { room: RoomSnapshot; world: WorldState }) => {
      gameAudio.unlock();
      this.isTitleDemo = false;
      this.isOnline = true;
      this.endedFired = false;
      this.killFeed = [];
      this.ragdolls.clear();
      this.world = payload.world;
      this.matchStartTime = Date.now();
      this.lastSentInput = null;
      this.onlineInputTimer = 0;
      this.ragdolls.syncAsteroids(this.world.asteroids);
      this.callbacks.onRoomUpdate?.(payload.room);
      this.emitHud();
    });

    socket.on('world:delta', (delta: WorldDeltaPacket) => {
      if (!this.isOnline || !this.world) return;
      this.world = applyWorldDelta(this.world, delta, this.localId);
    });

    socket.on('world:events', (events: SimEvent[]) => {
      if (!this.isOnline || !Array.isArray(events)) return;
      this.handleEvents(events);
    });

    socket.on('match:ended', (payload: { winnerId: string | null; world: WorldState }) => {
      if (!this.isOnline) return;
      this.world = payload.world;
      this.triggerMatchEnd(payload.winnerId);
    });

    if (this.pingTimer === null) {
      this.pingTimer = window.setInterval(() => {
        if (this.socket?.connected) {
          this.socket.emit('net:ping', Date.now(), this.ping);
        }
      }, 1200);
    }

    return socket;
  }

  public createRoom(
    name: string,
    color: string,
    weaponId: WeaponId,
    config: MatchConfig
  ): Promise<{ ok: boolean; error?: string; playerId?: string; room?: RoomSnapshot }> {
    const socket = this.connectSocket();
    return new Promise((resolve) => {
      socket.emit(
        'room:create',
        { name, color, weaponId, config, sessionToken: getSessionToken() },
        (res: { ok: boolean; error?: string; playerId?: string; room?: RoomSnapshot }) => {
          if (res?.ok && res.room && res.playerId) {
            this.localId = res.playerId;
            this.roomCode = res.room.code;
            this.callbacks.onRoomUpdate?.(res.room);
          }
          resolve(res);
        }
      );
    });
  }

  public joinRoom(
    code: string,
    name: string,
    color: string,
    weaponId: WeaponId
  ): Promise<{ ok: boolean; error?: string; playerId?: string; room?: RoomSnapshot }> {
    const socket = this.connectSocket();
    return new Promise((resolve) => {
      socket.emit(
        'room:join',
        { code: code.toUpperCase(), name, color, weaponId, sessionToken: getSessionToken() },
        (res: { ok: boolean; error?: string; playerId?: string; room?: RoomSnapshot; world?: WorldState }) => {
          if (res?.ok && res.room && res.playerId) {
            this.localId = res.playerId;
            this.roomCode = res.room.code;
            this.callbacks.onRoomUpdate?.(res.room);
            if (res.world) {
              this.world = res.world;
              this.isOnline = true;
              this.isTitleDemo = false;
            }
          }
          resolve(res);
        }
      );
    });
  }

  public updateRoomMember(patch: { name?: string; weaponId?: WeaponId; color?: string; ready?: boolean }) {
    this.socket?.emit('room:member_update', patch);
  }

  public updateRoomConfig(patch: Partial<MatchConfig>) {
    this.socket?.emit('room:config_update', patch);
  }

  public startRoomMatch(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Not connected.' });
        return;
      }
      this.socket.emit('room:start', {}, (res: { ok: boolean; error?: string }) => resolve(res));
    });
  }

  public returnRoomToLobby() {
    this.socket?.emit('room:return_lobby');
  }

  public leaveRoom() {
    this.socket?.emit('room:leave');
    this.roomCode = null;
    this.isOnline = false;
    this.callbacks.onRoomUpdate?.(null);
  }

  private hasInputChanged(prev: InputState | null, next: InputState): boolean {
    if (!prev) return true;
    if (
      next.jump ||
      next.skill ||
      next.dash ||
      next.toggleAdhesion ||
      next.orbitToggle ||
      next.emergencyThrust ||
      next.pilotToggle ||
      next.placeDevice ||
      next.cycleDeviceSlot ||
      next.toggleDeviceActive
    ) {
      return true;
    }
    if (prev.fire !== next.fire || prev.surfaceGrab !== next.surfaceGrab) return true;
    if (Boolean(prev.pilotBrake) !== Boolean(next.pilotBrake)) return true;
    if (Math.abs((prev.pilotThrust ?? 0) - (next.pilotThrust ?? 0)) > 0.04) return true;
    if (Math.abs((prev.pilotTurn ?? 0) - (next.pilotTurn ?? 0)) > 0.04) return true;
    if (Math.abs((prev.placeAngle ?? 0) - (next.placeAngle ?? 0)) > 0.04) return true;
    if (Math.abs(prev.move - next.move) > 0.04) return true;
    if (Math.abs(prev.moveY - next.moveY) > 0.04) return true;
    const da = Math.atan2(Math.sin(next.aimAngle - prev.aimAngle), Math.cos(next.aimAngle - prev.aimAngle));
    if (Math.abs(da) > 0.035) return true;
    return false;
  }

  // Touch Controls API
  public setTouchMove(x: number, y: number) {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  public setTouchAim(angle: number | null) {
    this.touchAimAngle = angle;
  }

  public setTouchFire(down: boolean) {
    gameAudio.unlock();
    this.touchFire = down;
  }

  public setTouchSkill(down: boolean) {
    gameAudio.unlock();
    this.touchSkill = down;
    if (down) this.pendingSkill = true;
  }

  public triggerJump() {
    gameAudio.unlock();
    this.pendingJump = true;
  }

  public triggerDash() {
    gameAudio.unlock();
    this.pendingDash = true;
  }

  public triggerToggleAdhesion() {
    gameAudio.unlock();
    this.pendingToggleAdhesion = true;
  }

  public triggerOrbitToggle() {
    gameAudio.unlock();
    this.pendingOrbitToggle = true;
  }

  public triggerEmergencyThrust() {
    gameAudio.unlock();
    this.pendingEmergencyThrust = true;
  }

  public setTouchSurfaceGrab(down: boolean) {
    gameAudio.unlock();
    this.touchSurfaceGrab = down;
  }

  public triggerPilotToggle() {
    gameAudio.unlock();
    this.pendingPilotToggle = true;
  }

  public setTouchPilotThrust(v: number) {
    this.touchPilotThrust = Math.max(-1, Math.min(1, v));
  }

  public setTouchPilotTurn(v: number) {
    this.touchPilotTurn = Math.max(-1, Math.min(1, v));
  }

  public setTouchPilotBrake(down: boolean) {
    this.touchPilotBrake = down;
  }

  public triggerPlaceDevice() {
    gameAudio.unlock();
    this.pendingPlaceDevice = true;
  }

  public triggerCycleDeviceSlot() {
    gameAudio.unlock();
    this.pendingCycleDeviceSlot = true;
  }

  public triggerToggleDeviceActive() {
    gameAudio.unlock();
    this.pendingToggleDeviceActive = true;
  }

  public rotatePlaceAngle(deltaRad: number) {
    this.placeAngleOffset += deltaRad;
  }

  private onKeyDown(e: KeyboardEvent) {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      if (!this.isTitleDemo) e.preventDefault();
    }
    if (e.repeat) return;
    gameAudio.unlock();
    this.keys.add(e.code);

    const binds = this.settings.keybinds ?? DEFAULT_KEYBINDS;
    const lp = this.world?.players.find((p) => p.id === this.localId);
    const isPiloting = Boolean(lp?.pilotingAsteroidId);

    if (e.code === (binds.pilot ?? 'KeyG')) {
      this.pendingPilotToggle = true;
    } else if (e.code === (binds.placeDevice ?? 'KeyB')) {
      this.pendingPlaceDevice = true;
    } else if (e.code === (binds.toggleDevice ?? 'KeyT')) {
      this.pendingToggleDeviceActive = true;
    } else if (e.code === 'KeyV') {
      this.pendingCycleDeviceSlot = true;
    } else if (e.code === 'BracketLeft') {
      this.placeAngleOffset -= Math.PI / 12;
    } else if (e.code === 'BracketRight') {
      this.placeAngleOffset += Math.PI / 12;
    }

    if (!isPiloting) {
      if (e.code === binds.jump || e.code === 'Space' || e.code === 'KeyW' || e.code === 'ArrowUp') {
        this.pendingJump = true;
        this.pendingEmergencyThrust = true;
      } else if (e.code === binds.dash) {
        this.pendingDash = true;
        this.pendingEmergencyThrust = true;
      } else if (e.code === binds.adhesion) {
        this.pendingToggleAdhesion = true;
      } else if (e.code === binds.orbit) {
        this.pendingOrbitToggle = true;
      }
    }
  }

  private onKeyUp(e: KeyboardEvent) {
    this.keys.delete(e.code);
  }

  private onMouseMove(e: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouseX = e.clientX - rect.left;
    this.mouseY = e.clientY - rect.top;

    if (this.world?.config.sandbox && this.sandboxDragging && this.sandboxSelectedId) {
      const ast = this.world.asteroids.find((a) => a.id === this.sandboxSelectedId);
      if (!ast) return;
      const mw = this.renderer.screenToWorld(this.mouseX, this.mouseY);
      if (this.sandboxTool === 'move') {
        ast.x = mw.x;
        ast.y = mw.y;
        ast.vx = 0;
        ast.vy = 0;
      } else if (this.sandboxTool === 'rotate') {
        ast.angle = Math.atan2(mw.y - ast.y, mw.x - ast.x);
      } else if (this.sandboxTool === 'scale') {
        const nextR = Math.max(24, Math.min(340, Math.hypot(mw.x - ast.x, mw.y - ast.y)));
        const ratio = nextR / Math.max(1, ast.radius);
        ast.localVertices = ast.localVertices.map((v) => ({ x: v.x * ratio, y: v.y * ratio }));
        ast.radius = nextR;
        if (ast.isHollow && ast.innerRadius) ast.innerRadius *= ratio;
      }
    }
  }

  private handleSandboxClick(wx: number, wy: number): boolean {
    if (!this.world?.config.sandbox) return false;

    // Device tools operate directly on mounted devices or nearest asteroid surface
    if (
      this.sandboxTool === 'device_delete' ||
      this.sandboxTool === 'device_rotate' ||
      this.sandboxTool === 'device_duplicate' ||
      this.sandboxTool === 'device_toggle'
    ) {
      const devs = this.world.devices ?? [];
      let bestDev: AsteroidDevice | null = null;
      let bestAst: AsteroidState | null = null;
      let bestD = 38;
      for (const d of devs) {
        const a = this.world.asteroids.find((x) => x.id === d.asteroidId);
        if (!a) continue;
        const wt = getDeviceWorldTransform(a, d);
        const dist = Math.hypot(wx - wt.x, wy - wt.y);
        if (dist < bestD) {
          bestD = dist;
          bestDev = d;
          bestAst = a;
        }
      }
      if (!bestDev || !bestAst) return false;
      if (this.sandboxTool === 'device_delete') {
        this.world.devices = devs.filter((d) => d.id !== bestDev!.id);
        this.emitHud();
        return true;
      }
      if (this.sandboxTool === 'device_rotate') {
        bestDev.localAngle += Math.PI / 6;
        return true;
      }
      if (this.sandboxTool === 'device_toggle') {
        if (bestDev.type === 'gravity_generator') {
          const order = ['attract', 'repel', 'off'] as const;
          const idx = order.indexOf(bestDev.gravityMode ?? 'attract');
          bestDev.gravityMode = order[(idx + 1) % order.length];
          bestDev.active = bestDev.gravityMode !== 'off';
        } else if (bestDev.type === 'gyroscope') {
          const order = ['stabilize', 'cw', 'ccw', 'stop'] as const;
          const idx = order.indexOf(bestDev.gyroMode ?? 'stabilize');
          bestDev.gyroMode = order[(idx + 1) % order.length];
          bestDev.active = true;
        } else {
          bestDev.active = !bestDev.active;
        }
        return true;
      }
      if (this.sandboxTool === 'device_duplicate') {
        const ang = bestDev.localAngle + 0.45;
        const nx = Math.cos(ang) * Math.hypot(bestDev.localX, bestDev.localY);
        const ny = Math.sin(ang) * Math.hypot(bestDev.localX, bestDev.localY);
        const snap = snapWorldToAsteroidSurface(
          bestAst,
          bestAst.x + Math.cos(bestAst.angle) * nx - Math.sin(bestAst.angle) * ny,
          bestAst.y + Math.sin(bestAst.angle) * nx + Math.cos(bestAst.angle) * ny
        );
        const check = canPlaceDevice(this.world, bestAst, bestDev.type, snap.localX, snap.localY);
        if (check.ok) {
          devs.push(
            createDevice(
              `dev_${this.world.nextEntityId++}`,
              bestDev.type,
              bestAst.id,
              snap.localX,
              snap.localY,
              snap.localAngle,
              this.localId
            )
          );
          this.handleEvents([
            {
              type: 'device_placed',
              x: snap.worldX,
              y: snap.worldY,
              playerId: this.localId,
              color: DEVICES_BY_TYPE[bestDev.type].color,
            },
          ]);
        }
        return true;
      }
    }

    const hit = this.world.asteroids.find((a) => Math.hypot(wx - a.x, wy - a.y) <= a.radius + 10);

    if (this.sandboxTool === 'device_place') {
      if (!hit) return false;
      const snap = snapWorldToAsteroidSurface(hit, wx, wy);
      const check = canPlaceDevice(this.world, hit, this.sandboxDeviceType, snap.localX, snap.localY);
      if (!check.ok) return true;
      if (!this.world.devices) this.world.devices = [];
      this.world.devices.push(
        createDevice(
          `dev_${this.world.nextEntityId++}`,
          this.sandboxDeviceType,
          hit.id,
          snap.localX,
          snap.localY,
          snap.localAngle + this.placeAngleOffset,
          this.localId
        )
      );
      this.handleEvents([
        {
          type: 'device_placed',
          x: snap.worldX,
          y: snap.worldY,
          playerId: this.localId,
          color: DEVICES_BY_TYPE[this.sandboxDeviceType].color,
        },
      ]);
      this.emitHud();
      return true;
    }

    if (this.sandboxTool === 'select') {
      this.sandboxSelectedId = hit?.id ?? null;
      this.callbacks.onSandboxSelect?.(hit ? { ...hit } : null);
      return Boolean(hit);
    }
    if (!hit) return false;

    this.sandboxSelectedId = hit.id;
    if (this.sandboxTool === 'move' || this.sandboxTool === 'rotate' || this.sandboxTool === 'scale') {
      this.sandboxDragging = true;
      this.callbacks.onSandboxSelect?.({ ...hit });
      return true;
    }
    if (this.sandboxTool === 'push') {
      hit.vx += (wx - hit.x) * -4 + 260;
      hit.vy += (wy - hit.y) * -4 - 120;
      return true;
    }
    if (this.sandboxTool === 'spin') {
      hit.omega = Math.max(-5, Math.min(5, hit.omega + 1.4));
      return true;
    }
    if (this.sandboxTool === 'delete') {
      this.world.asteroids = this.world.asteroids.filter((a) => a.id !== hit.id);
      this.sandboxSelectedId = null;
      this.callbacks.onSandboxSelect?.(null);
      return true;
    }
    if (this.sandboxTool === 'duplicate') {
      if (this.world.asteroids.length < CUSTOM_MAP_LIMITS.maxAsteroids) {
        const clone: AsteroidState = {
          ...hit,
          id: `sb_${this.world.nextEntityId++}`,
          x: hit.x + hit.radius * 1.4,
          y: hit.y + 30,
          localVertices: hit.localVertices.map((v) => ({ ...v })),
          vx: 0,
          vy: 0,
        };
        this.world.asteroids.push(clone);
        this.sandboxSelectedId = clone.id;
        this.callbacks.onSandboxSelect?.({ ...clone });
      }
      return true;
    }
    if (this.sandboxTool === 'freeze') {
      hit.frozen = !hit.frozen;
      if (hit.frozen) {
        hit.vx = 0;
        hit.vy = 0;
        hit.omega = 0;
      }
      this.callbacks.onSandboxSelect?.({ ...hit });
      return true;
    }
    if (this.sandboxTool === 'destroy') {
      const frags = splitAsteroidIntoFragments(hit, () => `frag_${this.world!.nextEntityId++}`, { extraCount: 1 });
      this.world.asteroids = this.world.asteroids.filter((a) => a.id !== hit.id);
      this.world.asteroids.push(...frags);
      this.sandboxSelectedId = null;
      this.callbacks.onSandboxSelect?.(null);
      this.handleEvents([{ type: 'asteroid_break', x: hit.x, y: hit.y, color: hit.rimColor }]);
      return true;
    }
    if (this.sandboxTool === 'orbit') {
      if (!this.sandboxOrbitAnchorId) {
        this.sandboxOrbitAnchorId = hit.id;
      } else if (this.sandboxOrbitAnchorId !== hit.id) {
        const anchor = this.world.asteroids.find((a) => a.id === this.sandboxOrbitAnchorId);
        if (anchor) {
          hit.orbitCenterId = anchor.id;
          hit.orbitDist = Math.max(anchor.radius + hit.radius + 40, Math.hypot(hit.x - anchor.x, hit.y - anchor.y));
          hit.orbitCurAngle = Math.atan2(hit.y - anchor.y, hit.x - anchor.x);
          hit.orbitAngVel = 0.65;
        }
        this.sandboxOrbitAnchorId = null;
      }
      return true;
    }
    return false;
  }

  private onMouseDown(e: MouseEvent) {
    gameAudio.unlock();
    if (e.button === 0) {
      if (this.world?.config.sandbox) {
        const rect = this.canvas.getBoundingClientRect();
        const mw = this.renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        if (this.handleSandboxClick(mw.x, mw.y)) return;
      }
      this.mouseDownLeft = true;
    }
    if (e.button === 2) {
      this.mouseDownRight = true;
      this.pendingSkill = true;
    }
  }

  private onMouseUp(e: MouseEvent) {
    if (e.button === 0) {
      this.mouseDownLeft = false;
      this.sandboxDragging = false;
    }
    if (e.button === 2) this.mouseDownRight = false;
  }

  private collectLocalInput(): InputState {
    const inp = createEmptyInput();
    this.inputSeq += 1;
    inp.seq = this.inputSeq;

    let mx = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) mx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) mx += 1;
    if (Math.abs(this.touchMoveX) > 0.05) mx = this.touchMoveX;

    let my = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) my -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) my += 1;
    if (Math.abs(this.touchMoveY) > 0.05) my = this.touchMoveY;

    inp.move = mx;
    inp.moveY = my;

    const lp = this.world?.players.find((p) => p.id === this.localId);
    if (this.touchAimAngle !== null) {
      inp.aimAngle = this.touchAimAngle + this.renderer.getCameraAngle();
      inp.aimDist = 280;
    } else if (lp) {
      const mw = this.renderer.screenToWorld(this.mouseX, this.mouseY);
      inp.aimAngle = Math.atan2(mw.y - lp.y, mw.x - lp.x);
      inp.aimDist = Math.min(540, Math.hypot(mw.x - lp.x, mw.y - lp.y));
    }

    const isPiloting = Boolean(lp?.pilotingAsteroidId);
    let pilotThrust = 0;
    let pilotTurn = 0;
    if (isPiloting) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) pilotThrust += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) pilotThrust -= 1;
      if (Math.abs(this.touchPilotThrust) > 0.05) pilotThrust = this.touchPilotThrust;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) pilotTurn -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) pilotTurn += 1;
      if (Math.abs(this.touchPilotTurn) > 0.05) pilotTurn = this.touchPilotTurn;
    }

    const grabCode = this.settings.keybinds?.grab ?? DEFAULT_KEYBINDS.grab ?? 'KeyG';
    inp.fire = !isPiloting && (this.mouseDownLeft || this.touchFire);
    // Telescope uses edge-triggered skill so holding right-click/button never immediately toggles OFF
    inp.skill =
      !isPiloting &&
      (lp?.weaponId === 'telescope'
        ? this.pendingSkill
        : this.mouseDownRight || this.touchSkill || this.pendingSkill);
    inp.jump = !isPiloting && this.pendingJump;
    inp.dash = !isPiloting && this.pendingDash;
    inp.toggleAdhesion = !isPiloting && this.pendingToggleAdhesion;
    inp.orbitToggle = !isPiloting && this.pendingOrbitToggle;
    inp.emergencyThrust = !isPiloting && this.pendingEmergencyThrust;
    inp.surfaceGrab = !isPiloting && (this.keys.has(grabCode) || this.touchSurfaceGrab);
    inp.pilotToggle = this.pendingPilotToggle;
    inp.pilotThrust = isPiloting ? pilotThrust : 0;
    inp.pilotTurn = isPiloting ? pilotTurn : 0;
    inp.pilotBrake = isPiloting && (this.keys.has('Space') || this.touchPilotBrake);
    inp.placeDevice = !isPiloting && this.pendingPlaceDevice;
    inp.placeAngle = this.placeAngleOffset;
    inp.cycleDeviceSlot = this.pendingCycleDeviceSlot;
    inp.toggleDeviceActive = this.pendingToggleDeviceActive;

    this.pendingJump = false;
    this.pendingDash = false;
    this.pendingSkill = false;
    this.pendingToggleAdhesion = false;
    this.pendingOrbitToggle = false;
    this.pendingEmergencyThrust = false;
    this.pendingPilotToggle = false;
    this.pendingPlaceDevice = false;
    this.pendingCycleDeviceSlot = false;
    this.pendingToggleDeviceActive = false;

    return inp;
  }

  private handleEvents(events: SimEvent[]) {
    if (!this.isTitleDemo) {
      this.renderer.spawnEvents(events, this.settings);
      for (const ev of events) {
        gameAudio.playEvent(ev, this.localId);
        if (ev.type === 'ko' && ev.text) {
          this.killFeed.unshift({
            id: `${Date.now()}_${Math.random()}`,
            text: ev.text,
            color: ev.color ?? '#FDE047',
            ttl: 4.5,
          });
          if (this.killFeed.length > 4) this.killFeed.pop();
          this.replayRecorder.considerMoment(ev.text, 50 + (ev.chainCount ?? 0) * 20, ev.attackerId ?? ev.targetId ?? null);
        } else if (ev.type === 'special_ko') {
          this.specialKoBanner = {
            label: ev.text ?? 'SPECIAL KO',
            sub: ev.chainCount && ev.chainCount >= 2 ? `CHAIN x${ev.chainCount}` : 'BONUS MASTERY XP',
            color: ev.color ?? '#FACC15',
            ttl: 2.8,
          };
          if (ev.chainCount && ev.chainCount >= 2) {
            this.recentChainCount = Math.max(this.recentChainCount, ev.chainCount);
            this.recentChainTimer = 4.5;
          }
          this.replayRecorder.considerMoment(
            ev.text ?? 'SPECIAL KO',
            100 + (ev.specialKos?.length ?? 1) * 40 + (ev.chainCount ?? 0) * 25,
            ev.attackerId ?? this.localId
          );
          const mode = this.world?.config.mode;
          if (
            ev.attackerId === this.localId &&
            ev.specialKos &&
            mode !== 'sandbox' &&
            mode !== 'tutorial' &&
            mode !== 'training'
          ) {
            const lp = this.world?.players.find((p) => p.id === this.localId);
            this.callbacks.onSpecialKo?.(
              ev.weaponId ?? lp?.weaponId ?? 'rocket',
              ev.specialKos,
              ev.chainCount ?? 0,
              ev.distance ?? 0
            );
          }
        } else if (ev.type === 'uranium_blast') {
          this.replayRecorder.considerMoment('URANIUM BLAST', 75, ev.attackerId ?? null);
        } else if (ev.type === 'asteroid_break') {
          this.replayRecorder.considerMoment('PLANET BREAK', 28, ev.attackerId ?? null);
        } else if (ev.type === 'orbit_lap') {
          const mode = this.world?.config.mode;
          if (ev.playerId === this.localId && mode !== 'sandbox' && mode !== 'tutorial' && mode !== 'training') {
            this.callbacks.onOrbitLap?.();
          }
        }
        if (ev.type === 'ko' && ev.longRangeMeteor) {
          const mode = this.world?.config.mode;
          if (ev.attackerId === this.localId && mode !== 'sandbox' && mode !== 'tutorial' && mode !== 'training') {
            this.callbacks.onLongRangeMeteorKo?.();
          }
        }
      }
    }
  }

  private triggerMatchEnd(winnerId: string | null) {
    if (this.endedFired || !this.world) return;
    this.endedFired = true;
    const lp = this.world.players.find((p) => p.id === this.localId);
    const won = winnerId === this.localId;
    gameAudio.playEvent(
      { type: won ? 'victory' : 'defeat', x: 0, y: 0, playerId: this.localId },
      this.localId
    );
    const playSeconds = Math.max(1, Math.round((Date.now() - this.matchStartTime) / 1000));
    this.callbacks.onMatchEnded(winnerId, {
      kos: lp?.kos ?? 0,
      deaths: lp?.deaths ?? 0,
      won,
      playSeconds,
    });
  }

  private startLoop() {
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = Math.max(0.001, (now - this.lastFrameTime) / 1000);
      const dt = Math.min(0.05, rawDt);
      this.lastFrameTime = now;
      this.fps = this.fps * 0.9 + (1 / rawDt) * 0.1;

      if (this.world) {
        if (this.isOnline) {
          // Dirty-checked immediate input send + 50ms heartbeat for <=50ms responsiveness
          this.onlineInputTimer += dt;
          const inp = this.collectLocalInput();
          if (this.hasInputChanged(this.lastSentInput, inp) || this.onlineInputTimer >= 0.05) {
            this.socket?.emit('game:input', inp);
            this.lastSentInput = inp;
            this.onlineInputTimer = 0;
          }
          // Lightweight dead-reckoning between 30Hz server deltas for fluid 60fps visuals
          for (const ast of this.world.asteroids) {
            ast.angle += ast.omega * dt;
            if (
              ast.kind === 'moving' ||
              ast.kind === 'meteor' ||
              ast.isArenaMeteor ||
              (ast.launchTimer ?? 0) > 0
            ) {
              ast.x += ast.vx * dt;
              ast.y += ast.vy * dt;
            }
          }
          for (const pl of this.world.players) {
            if (
              pl.respawnTimer <= 0 &&
              !pl.eliminated &&
              !pl.attachedAsteroidId &&
              pl.moveState !== 'ORBITING'
            ) {
              pl.x += pl.vx * dt * 0.85;
              pl.y += pl.vy * dt * 0.85;
            }
          }
          for (const pr of this.world.projectiles) {
            pr.x += pr.vx * dt;
            pr.y += pr.vy * dt;
          }
        } else {
          const isSandboxPaused = Boolean(this.world.config.sandbox && this.world.sandboxPaused);
          if (isSandboxPaused && this.sandboxStepQueued) {
            this.sandboxStepQueued = false;
            const inputs: Record<string, InputState> = {};
            inputs[this.localId] = this.collectLocalInput();
            for (const p of this.world.players) {
              if (p.isCpu) inputs[p.id] = computeCpuInput(this.world, p);
            }
            const evs = stepWorld(this.world, inputs, FIXED_DT);
            if (evs.length > 0) this.handleEvents(evs);
          } else if (!isSandboxPaused) {
            const scale = this.world.config.sandbox ? this.world.sandboxTimeScale ?? 1 : 1;
            this.accum += dt * scale;
            let guard = 0;
            while (this.accum >= FIXED_DT && guard < 6) {
              const inputs: Record<string, InputState> = {};
              if (!this.isTitleDemo) {
                inputs[this.localId] = this.collectLocalInput();
              }
              for (const p of this.world.players) {
                if (p.isCpu) {
                  inputs[p.id] = computeCpuInput(this.world, p);
                }
              }
              const evs = stepWorld(this.world, inputs, FIXED_DT);
              if (evs.length > 0) this.handleEvents(evs);
              if (this.world.phase === 'ENDED' && !this.isTitleDemo) {
                this.triggerMatchEnd(this.world.winnerId);
              }
              this.accum -= FIXED_DT;
              guard++;
            }
            if (guard >= 6) this.accum = 0;
          }
        }

        // Sync Matter.js ragdolls against polygon asteroids
        this.ragdolls.syncAsteroids(this.world.asteroids);
        this.ragdolls.update(this.world.players, dt);

        // Update VFX
        this.renderer.updateVfx(this.world, dt, this.settings);

        // Record BEST MOMENT replay snapshot ring buffer (~16Hz)
        if (!this.isTitleDemo && this.world.phase === 'PLAYING' && this.world.config.mode !== 'sandbox') {
          const cam = this.renderer.getCameraState();
          this.replayRecorder.record(this.world, dt, cam.x, cam.y, cam.zoom, cam.angle);
        }

        // Update kill feed & v1.3 banner TTLs
        for (let i = this.killFeed.length - 1; i >= 0; i--) {
          this.killFeed[i].ttl -= dt;
          if (this.killFeed[i].ttl <= 0) this.killFeed.splice(i, 1);
        }
        if (this.specialKoBanner) {
          this.specialKoBanner.ttl -= dt;
          if (this.specialKoBanner.ttl <= 0) this.specialKoBanner = null;
        }
        if (this.recentChainTimer > 0) {
          this.recentChainTimer -= dt;
          if (this.recentChainTimer <= 0) this.recentChainCount = 0;
        }

        // Draw frame
        const aimWorld = !this.isTitleDemo
          ? this.renderer.screenToWorld(this.mouseX, this.mouseY)
          : undefined;
        this.renderer.render(
          this.world,
          this.isTitleDemo ? null : this.localId,
          this.ragdolls,
          this.settings,
          this.isTitleDemo,
          aimWorld,
          { fps: this.fps, ping: this.ping },
          this.world.config.sandbox
            ? {
                selectedAsteroidId: this.sandboxSelectedId,
                activeTool: this.sandboxTool,
                deviceType: this.sandboxDeviceType,
                placeAngleOffset: this.placeAngleOffset,
              }
            : {
                selectedAsteroidId: null,
                placeAngleOffset: this.placeAngleOffset,
              }
        );

        // Emit throttled HUD snapshot (~15Hz) so React doesn't re-render at 60Hz!
        if (!this.isTitleDemo) {
          this.hudTimer += dt;
          if (this.hudTimer >= 0.066) {
            this.hudTimer = 0;
            this.emitHud();
          }
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private emitHud() {
    if (!this.world) return;
    const lp = this.world.players.find((p) => p.id === this.localId);
    const outDist = lp ? Math.hypot(lp.x, lp.y) / this.world.boundsRadius : 0;
    const fragCount = this.world.asteroids.filter((a) => a.isFragment).length;
    const mw = this.renderer.screenToWorld(this.mouseX, this.mouseY);
    const hoveredAst = this.world.asteroids.find(
      (a) => Math.hypot(mw.x - a.x, mw.y - a.y) <= a.radius + 8
    );
    const matInfo = hoveredAst
      ? {
          name: (hoveredAst.material && MATERIALS[hoveredAst.material]?.japaneseName) || hoveredAst.kind,
          hp: Math.round(hoveredAst.hp),
          maxHp: Math.round(hoveredAst.maxHp),
          color: (hoveredAst.material && MATERIALS[hoveredAst.material]?.rimColor) || hoveredAst.rimColor,
        }
      : null;

    this.callbacks.onHudUpdate({
      phase: this.world.phase,
      countdown: this.world.countdown,
      timeRemaining: this.world.timeRemaining,
      mode: this.world.config.mode,
      mapId: this.world.config.mapId,
      winnerId: this.world.winnerId,
      localId: this.localId,
      players: this.world.players.map((p) => {
        const orbitCand = p.moveState !== 'ORBITING' ? findOrbitCandidate(this.world!, p) : null;
        const orbitAnchor = p.orbitAsteroidId
          ? this.world!.asteroids.find((a) => a.id === p.orbitAsteroidId)
          : null;
        const orbitAnchorWarning = Boolean(
          orbitAnchor &&
            orbitAnchor.breakable !== false &&
            orbitAnchor.maxHp > 0 &&
            orbitAnchor.hp / orbitAnchor.maxHp <= 0.25
        );
        const buffsList: Array<{ type: SupplyItemType; remaining: number }> = [];
        if (p.buffs) {
          for (const key of Object.keys(p.buffs) as SupplyItemType[]) {
            const rem = p.buffs[key];
            if (rem && rem > 0) buffsList.push({ type: key, remaining: rem });
          }
        }
        return {
          id: p.id,
          name: p.name,
          color: p.color,
          isCpu: p.isCpu,
          weaponId: p.weaponId,
          hp: p.hp,
          maxHp: p.maxHp,
          kos: p.kos,
          deaths: p.deaths,
          lives: p.lives,
          damageDealt: p.damageDealt,
          eliminated: p.eliminated,
          adhesionOn: p.adhesionOn && !this.world!.zeroGravityOverride,
          moveState: p.moveState,
          speed: Math.round(Math.hypot(p.vx, p.vy)),
          orbitSpeed: Math.round(Math.abs(p.orbitSpeed || 0)),
          canOrbit: Boolean(orbitCand) || p.moveState === 'ORBITING',
          orbitAnchorWarning,
          skillCooldown: p.skillCooldown,
          skillMaxCooldown: p.skillMaxCooldown,
          dashCooldown: p.dashCooldown,
          solarHeat: p.solarHeat,
          ragdoll: p.ragdollTimer > 0,
          respawnTimer: p.respawnTimer,
          x: p.x,
          y: p.y,
          connected: p.connected,
          checkpointIndex: p.checkpointIndex ?? 0,
          buffs: buffsList,
          shieldActive: Boolean(p.shieldActive),
          emergencyThrusterCooldown: p.emergencyThrusterCooldown ?? 0,
          observationActive: Boolean(
            (p.buffs?.observation_data && p.buffs.observation_data > 0) ||
              (p.observationTimer ?? 0) > 0
          ),
          observationTimer: p.observationTimer ?? 0,
          observationEmpowered: Boolean(p.observationEmpowered),
          inShadow: Boolean(p.inShadow),
          deviceInventory: p.deviceInventory ? [...p.deviceInventory] : [],
          selectedDeviceSlot: p.selectedDeviceSlot ?? 0,
          pilotingAsteroidId: p.pilotingAsteroidId ?? null,
          pilotingCoreId: p.pilotingCoreId ?? null,
          canPilot: Boolean(
            this.world!.devicesEnabled && p.ragdollTimer <= 0 && findNearbyControlCore(this.world!, p)
          ),
          slingshotBoost: p.slingshotBoost ?? 0,
        };
      }),
      disasterWarning: this.world.disaster.warning,
      disasterActive: this.world.disaster.active,
      disasterBanner: this.world.disaster.bannerText,
      disasterTimer: this.world.disaster.warning
        ? this.world.disaster.warningTimer
        : this.world.disaster.activeTimer,
      zeroGravityOverride: this.world.zeroGravityOverride,
      outOfBoundsDist: outDist,
      ping: this.ping,
      isOnline: this.isOnline,
      connectionStatus: this.connectionStatus,
      killFeed: [...this.killFeed],
      trainingNoCooldown: this.world.config.trainingNoCooldown,
      checkpointCount: this.world.checkpoints?.length ?? 0,
      tutorial: this.world.tutorial ? { ...this.world.tutorial, completedIds: [...this.world.tutorial.completedIds] } : undefined,
      fps: Math.round(this.fps),
      asteroidCount: this.world.asteroids.length,
      fragmentCount: fragCount,
      specialKoBanner: this.specialKoBanner ? { ...this.specialKoBanner } : null,
      recentChainCount: this.recentChainCount,
      inspectedMaterial: matInfo,
      boundsRadius: Math.round(this.world.boundsRadius),
      sandboxPaused: Boolean(this.world.sandboxPaused),
      sandboxTimeScale: this.world.sandboxTimeScale ?? 1,
      devicesEnabled: Boolean(this.world.devicesEnabled),
      deviceCount: this.world.devices?.length ?? 0,
      pilotInfo: lp ? buildPilotHudInfo(this.world, lp) : null,
      sandboxInfiniteFuel: Boolean(this.world.sandboxInfiniteFuel),
      sandboxInfiniteEnergy: Boolean(this.world.sandboxInfiniteEnergy),
      sandboxDeviceInvincible: Boolean(this.world.sandboxDeviceInvincible),
    });
  }

  public dispose() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    window.removeEventListener('keydown', this.onKeyDownBound);
    window.removeEventListener('keyup', this.onKeyUpBound);
    this.canvas.removeEventListener('mousemove', this.onMouseMoveBound);
    this.canvas.removeEventListener('mousedown', this.onMouseDownBound);
    window.removeEventListener('mouseup', this.onMouseUpBound);
    this.canvas.removeEventListener('contextmenu', this.onContextMenuBound);
    window.removeEventListener('resize', this.onResizeBound);
    this.ragdolls.clear();
    this.socket?.disconnect();
    this.socket = null;
  }
}
