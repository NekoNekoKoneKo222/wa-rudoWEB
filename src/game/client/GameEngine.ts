import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { io, type Socket } from 'socket.io-client';
import {
  CONSTANTS,
  type Difficulty,
  type DroppedWeapon,
  type GameEvent,
  type GraphicsQuality,
  type MapBox,
  type MapId,
  type MatchConfig,
  type PlayerInput,
  type PlayerState,
  type PortalNode,
  type Projectile,
  type RoomInfo,
  type SimulationSnapshot,
  type WeaponId,
} from '../shared/types';
import { GameSimulation, createEmptyInput } from '../shared/simulation';
import { findSafe2DReturnPos, MAP_DEFS } from '../shared/maps';
import { WEAPONS } from '../shared/weapons';
import { createProceduralTextures, type ProceduralTextures } from './textures';
import { buildPlayerRig, buildWeaponMesh, type PlayerRig } from './models';
import { gameAudio } from './audio';
import { useGameStore, type ProjectedLabel } from '../../store/gameStore';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  scale: number;
  life: number;
  maxLife: number;
  gravity: number;
  color: THREE.Color;
}

interface Shockwave {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

interface Afterimage {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export interface TouchInputState {
  moveX: number;
  moveZ: number;
  aimX: number;
  aimY: number;
  aimActive: boolean;
  firing: boolean;
  shootPressed: boolean;
  shootReleased: boolean;
  jumpPressed: boolean;
  shiftPressed: boolean;
  interactPressed: boolean;
  throwPressed: boolean;
  reloadPressed: boolean;
  dashPressed: boolean;
  parryPressed: boolean;
  flattenHeld: boolean;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _camTarget = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _mouseNdc = new THREE.Vector2();
const _aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const _aimHit = new THREE.Vector3();

const PARTICLE_POOL_SIZE = 180;
const CASING_POOL_SIZE = 60;
const MAX_PROJECTILES_RENDER = 120;

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextures;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private accum = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  private measuredFps = 60;

  // Lighting
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  // Dynamic Scene Groups
  private mapGroup = new THREE.Group();
  private boxMeshes = new Map<string, THREE.Mesh>();
  private playerRigs = new Map<string, PlayerRig>();
  private dropMeshes = new Map<string, { group: THREE.Group; weaponId: WeaponId }>();
  private portalMeshes = new Map<string, THREE.Group>();
  private grappleLines = new Map<string, THREE.Line>();
  private aimLaser: THREE.Line;
  private planeGuideGroup = new THREE.Group();
  private safeReturnGhost: THREE.Mesh;

  // Pooled InstancedMeshes (Zero GC!)
  private sparkPool: Particle[] = [];
  private sparkMesh: THREE.InstancedMesh;
  private casingPool: Particle[] = [];
  private casingMesh: THREE.InstancedMesh;
  private projMesh: THREE.InstancedMesh;
  private shockwaves: Shockwave[] = [];
  private afterimages: Afterimage[] = [];

  // Rapier physics world (optional enhancement for debris shards)
  private rapierModule: typeof import('@dimforge/rapier3d-compat') | null = null;
  private rapierWorld: import('@dimforge/rapier3d-compat').World | null = null;
  private rapierDebris: Array<{ body: import('@dimforge/rapier3d-compat').RigidBody; mesh: THREE.Mesh; life: number }> = [];
  private debrisGroup = new THREE.Group();

  // Simulation & Networking
  private sim: GameSimulation;
  private activeMode: 'title' | 'local' | 'online' | 'training' = 'title';
  private localPlayerId = 'local_player';
  private socket: Socket | null = null;
  private latestSnapshot: SimulationSnapshot | null = null;
  private prevSnapshot: SimulationSnapshot | null = null;
  private lastSnapTime = 0;
  private hudSyncTimer = 0;
  private netSendTimer = 0;
  private builtMapId: MapId | null = null;
  private hitMarkerAlpha = 0;
  private shakeAmp = 0;

  // Camera transition state (smooth 0.35s 2D<->3D swing)
  private camBlend3D = 0; // 0 = 2D side view, 1 = 3D oblique view
  private camInitialized = false;
  private titleCamAngle = 0;
  private fovKick = 0;

  // Input state
  private keys = new Set<string>();
  private mouseDown = false;
  private mouseScreenX = 0;
  private mouseScreenY = 0;
  private pendingInput = {
    jumpPressed: false,
    dashPressed: false,
    shiftPressed: false,
    shootPressed: false,
    shootReleased: false,
    reloadPressed: false,
    interactPressed: false,
    throwPressed: false,
    parryPressed: false,
    slotSwitch: undefined as 0 | 1 | undefined,
  };
  public touch: TouchInputState = {
    moveX: 0,
    moveZ: 0,
    aimX: 1,
    aimY: 0,
    aimActive: false,
    firing: false,
    shootPressed: false,
    shootReleased: false,
    jumpPressed: false,
    shiftPressed: false,
    interactPressed: false,
    throwPressed: false,
    reloadPressed: false,
    dashPressed: false,
    parryPressed: false,
    flattenHeld: false,
  };

  private playerToken: string;

  constructor(container: HTMLElement) {
    this.container = container;
    this.playerToken = this.getOrCreateToken();

    // Detect software WebGL strictly by renderer string
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0e1726);
    this.scene.fog = new THREE.FogExp2(0x0e1726, 0.011);

    // Studio RoomEnvironment reflection map on every device
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(48, w / Math.max(1, h), 0.2, 220);
    this.camera.position.set(0, 6, 26);

    // 3-point warm/cool lighting rig
    this.hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffedd5, 1.9);
    this.keyLight.position.set(16, 28, 20);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 85;
    this.keyLight.shadow.camera.left = -34;
    this.keyLight.shadow.camera.right = 34;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -12;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0x818cf8, 0.85);
    this.rimLight.position.set(-18, 12, -18);
    this.scene.add(this.rimLight);

    this.textures = createProceduralTextures(this.renderer);

    this.scene.add(this.mapGroup);
    this.scene.add(this.debrisGroup);

    // Build 2D Combat Plane Guide Rail (shown cleanly when in 3D mode!)
    const railGeo = new THREE.BoxGeometry(56, 0.08, 0.22);
    const railMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
    const railMesh = new THREE.Mesh(railGeo, railMat);
    railMesh.position.set(0, 0.06, 0);
    this.planeGuideGroup.add(railMesh);

    const wallPlaneGeo = new THREE.PlaneGeometry(56, 14);
    const wallPlaneMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.06,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const wallPlane = new THREE.Mesh(wallPlaneGeo, wallPlaneMat);
    wallPlane.position.set(0, 7, 0);
    this.planeGuideGroup.add(wallPlane);
    this.planeGuideGroup.visible = false;
    this.scene.add(this.planeGuideGroup);

    // Safe 2D Return Ghost Marker
    this.safeReturnGhost = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1.85, 10),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35, wireframe: true })
    );
    this.safeReturnGhost.visible = false;
    this.scene.add(this.safeReturnGhost);

    // Aim Laser
    const laserGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(2, 0, 0)]);
    this.aimLaser = new THREE.Line(
      laserGeo,
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.5 })
    );
    this.aimLaser.frustumCulled = false;
    this.scene.add(this.aimLaser);

    // Instanced VFX Pools (Zero GC)
    const sparkGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, PARTICLE_POOL_SIZE);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.sparkMesh);
    for (let i = 0; i < PARTICLE_POOL_SIZE; i++) {
      this.sparkPool.push({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, vrx: 0, vry: 0, scale: 0, life: 0, maxLife: 1, gravity: -18, color: new THREE.Color(1, 1, 1) });
      _mat4.makeScale(0, 0, 0);
      this.sparkMesh.setMatrixAt(i, _mat4);
      this.sparkMesh.setColorAt(i, _color.setHex(0xffffff));
    }

    const casingGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.14, 6);
    casingGeo.rotateZ(Math.PI / 2);
    const casingMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.85, roughness: 0.25 });
    this.casingMesh = new THREE.InstancedMesh(casingGeo, casingMat, CASING_POOL_SIZE);
    this.casingMesh.frustumCulled = false;
    this.casingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.casingMesh);
    for (let i = 0; i < CASING_POOL_SIZE; i++) {
      this.casingPool.push({ active: false, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, vrx: 0, vry: 0, scale: 0, life: 0, maxLife: 1, gravity: -22, color: new THREE.Color(0xfbbf24) });
      _mat4.makeScale(0, 0, 0);
      this.casingMesh.setMatrixAt(i, _mat4);
    }

    const projGeo = new THREE.BoxGeometry(0.85, 0.12, 0.12);
    const projMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.projMesh = new THREE.InstancedMesh(projGeo, projMat, MAX_PROJECTILES_RENDER);
    this.projMesh.frustumCulled = false;
    this.projMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.projMesh);
    for (let i = 0; i < MAX_PROJECTILES_RENDER; i++) {
      _mat4.makeScale(0, 0, 0);
      this.projMesh.setMatrixAt(i, _mat4);
      this.projMesh.setColorAt(i, _color.setHex(0xffffff));
    }

    // Start title demo simulation
    this.sim = new GameSimulation('factory', 5, true);
    this.sim.fillBots(4, 'NORMAL');
    this.rebuildMapScene('factory');
    this.latestSnapshot = this.sim.getSnapshot();

    // Warm up Rapier3D physics asynchronously
    void this.initRapier();

    // Probe backend online server availability
    void this.initSocketProbe();

    // Attach listeners
    this.bindEvents();

    // Pre-compile shaders on hardware GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.scheduleNextFrame();
  }

  private getOrCreateToken(): string {
    try {
      const key = 'dg_player_token';
      const existing = localStorage.getItem(key);
      if (existing && existing.length >= 8) return existing;
      const fresh = `tk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(key, fresh);
      return fresh;
    } catch {
      return `tk_${Math.random().toString(36).slice(2, 12)}`;
    }
  }

  private async initRapier(): Promise<void> {
    if (this.isSoftwareGl) return; // keep software GL snappy while local/server sim handles all collisions
    try {
      const RAPIER = await import('@dimforge/rapier3d-compat');
      await RAPIER.init();
      this.rapierModule = RAPIER;
      this.rapierWorld = new RAPIER.World({ x: 0, y: -22, z: 0 });
      // Ground plane collider for physical debris & casings
      const groundDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0);
      const groundBody = this.rapierWorld.createRigidBody(groundDesc);
      this.rapierWorld.createCollider(RAPIER.ColliderDesc.cuboid(30, 0.5, 10), groundBody);
    } catch {
      // Simulation physics remains 100% authoritative even without WASM
    }
  }

  private async initSocketProbe(): Promise<void> {
    try {
      const res = await fetch('/api/health');
      if (res.ok) {
        useGameStore.getState().setOnlineAvailable(true);
      }
    } catch {
      useGameStore.getState().setOnlineAvailable(false);
    }
  }

  private ensureSocket(): Socket {
    if (this.socket && this.socket.connected) return this.socket;
    if (this.socket) {
      this.socket.connect();
      return this.socket;
    }
    const sock = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 8,
      reconnectionDelay: 600,
    });

    sock.on('connect', () => {
      useGameStore.getState().setHud({ onlineConnected: true });
      useGameStore.getState().setOnlineAvailable(true);
      // Rejoin room if disconnected during match
      const room = useGameStore.getState().roomInfo;
      if (room && this.activeMode === 'online') {
        sock.emit('room:reconnect', { code: room.code, token: this.playerToken });
      }
    });

    sock.on('disconnect', () => {
      useGameStore.getState().setHud({ onlineConnected: false });
    });

    sock.on('room:update', (room: RoomInfo) => {
      useGameStore.getState().setRoomInfo(room);
      useGameStore.getState().setOnlineError(null);
      if (room.phase === 'playing' && useGameStore.getState().screen !== 'playing') {
        this.activeMode = 'online';
        this.rebuildMapScene(room.mapId);
        useGameStore.getState().setScreen('playing');
      } else if (room.phase === 'results' && useGameStore.getState().screen === 'playing') {
        this.finishToResults();
      }
    });

    sock.on('room:joined', (payload: { playerId: string; room: RoomInfo }) => {
      this.localPlayerId = payload.playerId;
      useGameStore.getState().setRoomInfo(payload.room);
      useGameStore.getState().setOnlineError(null);
      useGameStore.getState().setHud({ localId: payload.playerId });
    });

    sock.on('room:error', (msg: string) => {
      useGameStore.getState().setOnlineError(msg);
    });

    sock.on('game:snapshot', (snap: SimulationSnapshot) => {
      if (this.activeMode !== 'online') return;
      this.prevSnapshot = this.latestSnapshot;
      this.latestSnapshot = snap;
      this.lastSnapTime = performance.now();
      if (this.builtMapId !== snap.mapId) {
        this.rebuildMapScene(snap.mapId);
      }
      this.processGameEvents(snap.events);
      if (snap.phase === 'results' && useGameStore.getState().screen === 'playing') {
        this.finishToResults();
      }
    });

    this.socket = sock;
    return sock;
  }

  public createOnlineRoom(cfg: MatchConfig): void {
    gameAudio.unlock();
    const sock = this.ensureSocket();
    sock.emit('room:create', {
      token: this.playerToken,
      playerName: cfg.playerName,
      mapId: cfg.mapId,
      weaponId: cfg.weaponId,
      matchMinutes: cfg.matchMinutes,
      cpuBackfill: cfg.cpuBackfill,
      cpuDifficulty: cfg.cpuDifficulty,
    });
  }

  public joinOnlineRoom(code: string, cfg: MatchConfig): void {
    gameAudio.unlock();
    const sock = this.ensureSocket();
    sock.emit('room:join', {
      code: code.trim().toUpperCase(),
      token: this.playerToken,
      playerName: cfg.playerName,
      weaponId: cfg.weaponId,
    });
  }

  public updateOnlineRoom(cfg: Partial<{ mapId: MapId; matchMinutes: 3 | 4 | 5; cpuBackfill: boolean; cpuDifficulty: Difficulty; weaponId: WeaponId }>): void {
    const room = useGameStore.getState().roomInfo;
    if (!room || !this.socket) return;
    this.socket.emit('room:config', { code: room.code, ...cfg });
  }

  public startOnlineMatch(): void {
    const room = useGameStore.getState().roomInfo;
    if (!room || !this.socket) return;
    gameAudio.unlock();
    this.socket.emit('room:start', { code: room.code });
  }

  public leaveOnlineRoom(): void {
    const room = useGameStore.getState().roomInfo;
    if (room && this.socket) {
      this.socket.emit('room:leave', { code: room.code });
    }
    useGameStore.getState().setRoomInfo(null);
    if (this.activeMode === 'online') {
      this.returnToTitle();
    }
  }

  public startLocalMatch(cfg: MatchConfig): void {
    gameAudio.unlock();
    this.activeMode = cfg.mode === 'training' ? 'training' : 'local';
    this.localPlayerId = 'local_player';
    this.sim = new GameSimulation(cfg.mapId, cfg.matchMinutes, cfg.mode === 'training');
    this.sim.addPlayer({
      id: this.localPlayerId,
      name: cfg.playerName || 'YOU',
      isBot: false,
      weaponId: cfg.weaponId,
      colorIndex: 0,
    });
    const bots = cfg.mode === 'training' ? 2 : Math.max(1, cfg.cpuCount);
    this.sim.fillBots(1 + bots, cfg.cpuDifficulty);
    this.clearDynamicEntities();
    this.rebuildMapScene(cfg.mapId);
    this.latestSnapshot = this.sim.getSnapshot();
    this.prevSnapshot = null;
    this.camInitialized = false;
    this.camBlend3D = 0;
    useGameStore.getState().setHud({ localId: this.localPlayerId, results: [], banners: [] });
    useGameStore.getState().setScreen('playing');
  }

  public returnToTitle(): void {
    this.activeMode = 'title';
    this.sim = new GameSimulation(useGameStore.getState().mapId, 5, true);
    this.sim.fillBots(4, 'NORMAL');
    this.clearDynamicEntities();
    this.rebuildMapScene(useGameStore.getState().mapId);
    this.latestSnapshot = this.sim.getSnapshot();
    useGameStore.getState().setScreen('title');
  }

  public applyQuality(q: GraphicsQuality): void {
    if (this.isSoftwareGl) return;
    if (q === 'LOW') {
      this.renderer.setPixelRatio(0.85);
      this.renderer.shadowMap.enabled = false;
    } else if (q === 'MEDIUM') {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
      this.renderer.shadowMap.enabled = true;
    } else {
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2.0));
      this.renderer.shadowMap.enabled = true;
    }
    this.keyLight.castShadow = this.renderer.shadowMap.enabled;
  }

  private clearDynamicEntities(): void {
    for (const rig of this.playerRigs.values()) {
      this.scene.remove(rig.root);
      rig.dispose();
    }
    this.playerRigs.clear();

    for (const d of this.dropMeshes.values()) this.scene.remove(d.group);
    this.dropMeshes.clear();

    for (const p of this.portalMeshes.values()) this.scene.remove(p);
    this.portalMeshes.clear();

    for (const l of this.grappleLines.values()) this.scene.remove(l);
    this.grappleLines.clear();
  }

  private rebuildMapScene(mapId: MapId): void {
    this.builtMapId = mapId;
    while (this.mapGroup.children.length > 0) {
      const c = this.mapGroup.children[0];
      this.mapGroup.remove(c);
    }
    this.boxMeshes.clear();

    const def = MAP_DEFS[mapId];
    const bg = new THREE.Color(def.skyColor);
    this.scene.background = bg;
    this.scene.fog = new THREE.FogExp2(def.fogColor, def.fogDensity);
    this.hemiLight.color.set(def.ambientSky);
    this.hemiLight.groundColor.set(def.ambientGround);
    this.keyLight.color.set(def.keyLightColor);

    const floorTex =
      mapId === 'paper_city'
        ? this.textures.floorPaper
        : mapId === 'fractured_space'
        ? this.textures.floorVoid
        : this.textures.floorSteel;

    for (const b of def.boxes) {
      const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
      let mat: THREE.MeshStandardMaterial;

      if (b.kind === 'ground') {
        mat = new THREE.MeshStandardMaterial({
          map: floorTex,
          color: 0xffffff,
          roughness: mapId === 'paper_city' ? 0.85 : 0.62,
          metalness: mapId === 'paper_city' ? 0.05 : 0.45,
        });
      } else if (b.kind === 'container') {
        mat = new THREE.MeshStandardMaterial({
          map: this.textures.containerRibs,
          color: new THREE.Color(b.color),
          roughness: 0.48,
          metalness: 0.65,
        });
      } else if (b.kind === 'conveyor') {
        mat = new THREE.MeshStandardMaterial({
          map: this.textures.conveyorStripe,
          color: 0xffffff,
          roughness: 0.72,
          metalness: 0.25,
        });
      } else if (b.kind === 'paper_wall') {
        mat = new THREE.MeshStandardMaterial({
          map: this.textures.paperFacade,
          color: new THREE.Color(b.color),
          roughness: 0.92,
          metalness: 0.02,
        });
      } else if (b.kind === 'paper_gap_wall') {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          emissive: new THREE.Color(b.accent ?? '#ec4899'),
          emissiveIntensity: 0.14,
          roughness: 0.85,
          metalness: 0.05,
        });
      } else if (b.kind === 'destructible') {
        mat = new THREE.MeshStandardMaterial({
          map: this.textures.crateWood,
          color: new THREE.Color(b.color),
          roughness: 0.68,
          metalness: 0.18,
        });
      } else if (b.kind === 'shifting_wall') {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          emissive: new THREE.Color(b.accent ?? '#c084fc'),
          emissiveIntensity: 0.42,
          roughness: 0.25,
          metalness: 0.72,
        });
      } else if (b.kind === 'elevator') {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          emissive: new THREE.Color(b.accent ?? '#fde68a'),
          emissiveIntensity: 0.15,
          roughness: 0.35,
          metalness: 0.65,
        });
      } else {
        mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(b.color),
          roughness: mapId === 'paper_city' ? 0.8 : 0.45,
          metalness: mapId === 'paper_city' ? 0.08 : 0.55,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.x, b.y, b.z);
      mesh.castShadow = b.kind !== 'ground';
      mesh.receiveShadow = true;

      // Crisp accent edge trim on platforms / containers / shifting walls
      if (b.accent && (b.kind === 'platform' || b.kind === 'elevator' || b.kind === 'shifting_wall' || b.kind === 'paper_wall')) {
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(b.w + 0.06, Math.min(0.14, b.h * 0.25), b.d + 0.06),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(b.accent) })
        );
        trim.position.y = b.h * 0.5 - 0.05;
        mesh.add(trim);
      }

      this.mapGroup.add(mesh);
      this.boxMeshes.set(b.id, mesh);
    }

    // Atmospheric background landmarks for rich depth perception during 2D->3D shift!
    this.buildBackgroundLandmarks(mapId);
  }

  private buildBackgroundLandmarks(mapId: MapId): void {
    const landmarkGroup = new THREE.Group();
    if (mapId === 'factory') {
      const girderMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.75, roughness: 0.35 });
      const glowMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      for (let x = -24; x <= 24; x += 12) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.2, 24, 1.2), girderMat);
        col.position.set(x, 10, -14);
        landmarkGroup.add(col);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.35, 0.4), glowMat);
        lamp.position.set(x, 14, -13.2);
        landmarkGroup.add(lamp);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(58, 1.2, 1.8), girderMat);
      beam.position.set(0, 17, -14);
      landmarkGroup.add(beam);
    } else if (mapId === 'paper_city') {
      const colors = [0xf1f5f9, 0xe0f2fe, 0xfef3c7, 0xede9fe, 0xfce7f3];
      for (let i = 0; i < 12; i++) {
        const h = 10 + (i % 4) * 5.5;
        const w = 3.5 + (i % 3) * 1.4;
        const sheet = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 0.25),
          new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.9, metalness: 0 })
        );
        sheet.position.set(-28 + i * 5.2, h * 0.5 - 1, -13 - (i % 3) * 3.5);
        landmarkGroup.add(sheet);
      }
    } else {
      // Fractured space floating shards
      const shardGeo = new THREE.OctahedronGeometry(1.8, 0);
      const shardMat = new THREE.MeshStandardMaterial({
        color: 0x4c1d95,
        emissive: 0x7c3aed,
        emissiveIntensity: 0.4,
        roughness: 0.2,
        metalness: 0.8,
      });
      const inst = new THREE.InstancedMesh(shardGeo, shardMat, 22);
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2;
        const rad = 28 + (i % 3) * 8;
        _pos.set(Math.cos(ang) * rad, Math.sin(i * 1.7) * 10 + 6, Math.sin(ang) * 10 - 16);
        _euler.set(i * 0.7, i * 1.2, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(0.6 + (i % 4) * 0.45);
        _mat4.compose(_pos, _quat, _scale);
        inst.setMatrixAt(i, _mat4);
      }
      inst.computeBoundingSphere();
      landmarkGroup.add(inst);
    }
    this.mapGroup.add(landmarkGroup);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('wheel', this.onWheel, { passive: true });
    dom.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent): void => {
    if (useGameStore.getState().screen !== 'playing') return;
    const snap = this.latestSnapshot;
    const local = snap?.players.find((p) => p.id === this.localPlayerId);
    if (!local) return;
    this.pendingInput.slotSwitch = local.activeSlot === 0 ? 1 : 0;
    void e;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    gameAudio.unlock();
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    const isFresh = !this.keys.has(code);
    this.keys.add(code);

    if (useGameStore.getState().screen !== 'playing') return;
    if (!isFresh) return;

    if (code === 'KeyW' || code === 'ArrowUp') this.pendingInput.jumpPressed = true;
    if (code === 'Space') this.pendingInput.dashPressed = true;
    if (code === 'ShiftLeft' || code === 'ShiftRight') this.pendingInput.shiftPressed = true;
    if (code === 'KeyR') this.pendingInput.reloadPressed = true;
    if (code === 'KeyE') this.pendingInput.interactPressed = true;
    if (code === 'KeyF') this.pendingInput.throwPressed = true;
    if (code === 'KeyV') this.pendingInput.parryPressed = true;
    if (code === 'Digit1') this.pendingInput.slotSwitch = 0;
    if (code === 'Digit2') this.pendingInput.slotSwitch = 1;
    if (code === 'Tab') {
      const local = this.latestSnapshot?.players.find((p) => p.id === this.localPlayerId);
      if (local) this.pendingInput.slotSwitch = local.activeSlot === 0 ? 1 : 0;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerMove = (e: PointerEvent): void => {
    this.mouseScreenX = e.clientX;
    this.mouseScreenY = e.clientY;
  };

  private onPointerDown = (e: PointerEvent): void => {
    gameAudio.unlock();
    if (useGameStore.getState().screen !== 'playing') return;
    if (e.pointerType === 'touch') return; // handled by multi-touch overlay
    if (e.button === 0) {
      this.mouseDown = true;
      this.pendingInput.shootPressed = true;
    } else if (e.button === 2) {
      this.pendingInput.parryPressed = true;
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    if (e.button === 0 && this.mouseDown) {
      this.mouseDown = false;
      this.pendingInput.shootReleased = true;
    }
  };

  private gatherLocalInput(local: PlayerState | undefined): PlayerInput {
    const inp = createEmptyInput();
    const t = this.touch;

    // Movement (combine keyboard + left virtual stick)
    let moveX = t.moveX;
    let moveZ = t.moveZ;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (local?.dimMode === '3D') {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
      // Allow separate depth keys too (I/K) if user wants while jumping with W
      if (this.keys.has('KeyI')) moveZ -= 1;
      if (this.keys.has('KeyK')) moveZ += 1;
    }
    inp.moveX = Math.max(-1, Math.min(1, moveX));
    inp.moveZ = Math.max(-1, Math.min(1, moveZ));
    inp.crouch = local?.dimMode !== '3D' && (this.keys.has('KeyS') || this.keys.has('ArrowDown'));
    inp.jumpHeld = this.keys.has('KeyW') || this.keys.has('ArrowUp');
    inp.flattenHeld = this.keys.has('KeyQ') || this.keys.has('KeyC') || t.flattenHeld;

    inp.jumpPressed = this.pendingInput.jumpPressed || t.jumpPressed;
    inp.dashPressed = this.pendingInput.dashPressed || t.dashPressed;
    inp.shiftPressed = this.pendingInput.shiftPressed || t.shiftPressed;
    inp.reloadPressed = this.pendingInput.reloadPressed || t.reloadPressed;
    inp.interactPressed = this.pendingInput.interactPressed || t.interactPressed;
    inp.throwPressed = this.pendingInput.throwPressed || t.throwPressed;
    inp.parryPressed = this.pendingInput.parryPressed || t.parryPressed;
    inp.slotSwitch = this.pendingInput.slotSwitch;

    inp.shootHeld = this.mouseDown || t.firing;
    inp.shootPressed = this.pendingInput.shootPressed || t.shootPressed;
    inp.shootReleased = this.pendingInput.shootReleased || t.shootReleased;

    // Clear one-shot flags
    this.pendingInput.jumpPressed = false;
    this.pendingInput.dashPressed = false;
    this.pendingInput.shiftPressed = false;
    this.pendingInput.shootPressed = false;
    this.pendingInput.shootReleased = false;
    this.pendingInput.reloadPressed = false;
    this.pendingInput.interactPressed = false;
    this.pendingInput.throwPressed = false;
    this.pendingInput.parryPressed = false;
    this.pendingInput.slotSwitch = undefined;
    t.shootPressed = false;
    t.shootReleased = false;
    t.jumpPressed = false;
    t.shiftPressed = false;
    t.interactPressed = false;
    t.throwPressed = false;
    t.reloadPressed = false;
    t.dashPressed = false;
    t.parryPressed = false;

    // 360-degree Aim calculation
    if (t.aimActive) {
      inp.aimX = t.aimX;
      inp.aimY = t.aimY;
      inp.aimZ = 0;
      inp.aimAngle = Math.atan2(t.aimY, t.aimX);
    } else if (local) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      _mouseNdc.x = ((this.mouseScreenX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      _mouseNdc.y = -((this.mouseScreenY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      _raycaster.setFromCamera(_mouseNdc, this.camera);
      _aimPlane.set(new THREE.Vector3(0, 0, 1), -local.z);
      if (_raycaster.ray.intersectPlane(_aimPlane, _aimHit)) {
        const dx = _aimHit.x - local.x;
        const dy = _aimHit.y - (local.y + 1.15);
        const len = Math.hypot(dx, dy) || 1;
        inp.aimX = dx / len;
        inp.aimY = dy / len;
        inp.aimZ = 0;
        inp.aimAngle = Math.atan2(inp.aimY, inp.aimX);
      }
    }

    return inp;
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    // FPS measurement
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.5) {
      this.measuredFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
    }

    // Step simulation
    if (this.activeMode === 'online') {
      const local = this.latestSnapshot?.players.find((p) => p.id === this.localPlayerId);
      const inp = this.gatherLocalInput(local);
      this.netSendTimer += rawDt;
      if (this.netSendTimer >= 1 / 30 && this.socket?.connected) {
        this.netSendTimer = 0;
        const room = useGameStore.getState().roomInfo;
        if (room) this.socket.emit('player:input', { code: room.code, input: inp });
      }
    } else {
      this.accum += rawDt;
      const fixed = CONSTANTS.FIXED_DT;
      while (this.accum >= fixed) {
        if (this.activeMode === 'local' || this.activeMode === 'training') {
          const local = this.sim.players.find((p) => p.id === this.localPlayerId);
          const inp = this.gatherLocalInput(local);
          this.sim.setInput(this.localPlayerId, inp);
        }
        this.sim.step(fixed, false);
        this.accum -= fixed;
      }
      const snap = this.sim.getSnapshot(true);
      this.latestSnapshot = snap;
      this.processGameEvents(snap.events);
      if (snap.phase === 'results' && useGameStore.getState().screen === 'playing') {
        this.finishToResults();
      }
    }

    // Step optional Rapier3D physics debris
    if (this.rapierWorld) {
      this.rapierWorld.step();
      for (let i = this.rapierDebris.length - 1; i >= 0; i--) {
        const d = this.rapierDebris[i];
        d.life -= rawDt;
        if (d.life <= 0) {
          this.debrisGroup.remove(d.mesh);
          this.rapierWorld.removeRigidBody(d.body);
          d.mesh.geometry.dispose();
          (d.mesh.material as THREE.Material).dispose();
          this.rapierDebris.splice(i, 1);
        } else {
          const t = d.body.translation();
          const r = d.body.rotation();
          d.mesh.position.set(t.x, t.y, t.z);
          d.mesh.quaternion.set(r.x, r.y, r.z, r.w);
        }
      }
    }

    // Update Three.js visuals from snapshot
    if (this.latestSnapshot) {
      this.syncScene(this.latestSnapshot, rawDt);
    }

    // Update pooled VFX
    this.updateVfx(rawDt);

    // Update camera
    this.updateCamera(rawDt);

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Throttled React HUD sync (~20Hz)
    this.hudSyncTimer += rawDt;
    if (this.hudSyncTimer >= 0.05 && this.latestSnapshot) {
      this.hudSyncTimer = 0;
      this.syncHud(this.latestSnapshot);
    }

    this.scheduleNextFrame();
  };

  private finishToResults(): void {
    const snap = this.latestSnapshot;
    if (!snap) return;
    const rows = [...snap.players]
      .sort((a, b) => b.ko - a.ko || a.deaths - b.deaths)
      .map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        isBot: p.isBot,
        ko: p.ko,
        deaths: p.deaths,
        steals: p.steals,
        dodges: p.dodges,
      }));
    useGameStore.getState().setHud({ results: rows });
    useGameStore.getState().setScreen('results');
  }

  private processGameEvents(events: GameEvent[]): void {
    const store = useGameStore.getState();
    const isPlaying = store.screen === 'playing';
    for (const ev of events) {
      const involvesLocal = ev.actorId === this.localPlayerId || ev.targetId === this.localPlayerId;
      switch (ev.type) {
        case 'shot':
          if (isPlaying) gameAudio.playShot(ev.weaponId);
          this.spawnSparks(ev.x, ev.y, ev.z, 5, ev.color ?? '#fde047', 6);
          this.spawnCasing(ev.x, ev.y, ev.z, -(ev.nx ?? 1) * 3.5);
          if (ev.actorId === this.localPlayerId && (ev.weaponId === 'SHOTGUN' || ev.weaponId === 'RAILGUN' || ev.weaponId === 'SNIPER')) {
            this.shakeAmp = Math.max(this.shakeAmp, ev.weaponId === 'RAILGUN' ? 0.45 : 0.28);
            this.fovKick = Math.max(this.fovKick, 4.5);
          }
          break;
        case 'hit':
          this.spawnSparks(ev.x, ev.y, ev.z, 8, ev.color ?? '#f87171', 8);
          if (ev.actorId === this.localPlayerId && isPlaying) {
            this.hitMarkerAlpha = 1.0;
            gameAudio.playHit();
          }
          break;
        case 'bounce':
          this.spawnSparks(ev.x, ev.y, ev.z, 7, ev.color ?? '#facc15', 10);
          break;
        case 'shift':
          if (involvesLocal && isPlaying) {
            gameAudio.playShift(ev.label === '3D SHIFT');
            this.fovKick = 5.5;
          }
          this.spawnShockwave(ev.x, ev.y, ev.z, ev.color ?? '#a855f7', 2.4, 0.35);
          break;
        case 'dodge':
          if (involvesLocal && isPlaying) {
            gameAudio.playDodge();
            store.pushBanner('DIMENSION DODGE!', '#c084fc');
          }
          this.spawnAfterimage(ev.x, ev.y - 0.9, ev.z, 0xc084fc);
          break;
        case 'backside':
          if (involvesLocal && isPlaying) {
            gameAudio.playSteal();
            store.pushBanner('BACKSIDE ATTACK! 1.5x', '#e879f9');
            this.shakeAmp = Math.max(this.shakeAmp, 0.35);
          }
          this.spawnSparks(ev.x, ev.y, ev.z, 14, '#e879f9', 12);
          break;
        case 'crush':
          if (isPlaying) gameAudio.playCrush();
          this.spawnShockwave(ev.x, ev.y, ev.z, '#a855f7', ev.radius ?? 3.8, 0.45);
          this.shakeAmp = Math.max(this.shakeAmp, 0.5);
          if (involvesLocal && isPlaying) store.pushBanner('DIMENSION CRUSH!', '#a855f7');
          break;
        case 'steal':
          if (involvesLocal && isPlaying) {
            gameAudio.playSteal();
            store.pushBanner(ev.label ?? 'WEAPON STOLEN!', '#facc15');
          }
          this.spawnSparks(ev.x, ev.y, ev.z, 10, '#facc15', 9);
          break;
        case 'disarm':
          if (involvesLocal && isPlaying) store.pushBanner('DISARMED!', '#fb7185');
          this.spawnSparks(ev.x, ev.y, ev.z, 8, '#fb7185', 8);
          break;
        case 'parry':
          if (isPlaying) gameAudio.playParry();
          if (ev.label && involvesLocal && isPlaying) store.pushBanner(ev.label, '#facc15');
          this.spawnShockwave(ev.x, ev.y, ev.z, '#facc15', 1.8, 0.28);
          break;
        case 'ko':
          if (involvesLocal && isPlaying) {
            gameAudio.playKo();
            if (ev.actorId === this.localPlayerId) store.pushBanner(ev.label ?? 'KO!', '#38bdf8');
          }
          this.spawnSparks(ev.x, ev.y, ev.z, 22, ev.color ?? '#f43f5e', 14);
          this.spawnShockwave(ev.x, ev.y, ev.z, ev.color ?? '#f43f5e', 3.4, 0.48);
          this.spawnDebris(ev.x, ev.y, ev.z, ev.color ?? '#f43f5e', 5);
          this.shakeAmp = Math.max(this.shakeAmp, 0.4);
          break;
        case 'reload':
          if (ev.actorId === this.localPlayerId && isPlaying) gameAudio.playReload();
          break;
        case 'crate_break':
          this.spawnSparks(ev.x, ev.y, ev.z, 18, ev.color ?? '#d97706', 11);
          this.spawnDebris(ev.x, ev.y, ev.z, ev.color ?? '#ca8a04', 6);
          break;
        case 'portal':
          this.spawnShockwave(ev.x, ev.y, ev.z, ev.color ?? '#38bdf8', 2.2, 0.35);
          break;
        default:
          break;
      }
    }
  }

  private spawnSparks(x: number, y: number, z: number, count: number, hexStr: string, speed: number): void {
    const col = new THREE.Color(hexStr);
    let spawned = 0;
    for (let i = 0; i < this.sparkPool.length && spawned < count; i++) {
      const p = this.sparkPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        const a = Math.random() * Math.PI * 2;
        const e = (Math.random() - 0.3) * Math.PI;
        const s = speed * (0.4 + Math.random() * 0.8);
        p.vx = Math.cos(a) * Math.cos(e) * s;
        p.vy = Math.sin(e) * s + 2.5;
        p.vz = Math.sin(a) * Math.cos(e) * s * 0.6;
        p.scale = 0.65 + Math.random() * 0.85;
        p.life = 0.25 + Math.random() * 0.25;
        p.maxLife = p.life;
        p.gravity = -18;
        p.color.copy(col);
        this.sparkMesh.setColorAt(i, p.color);
        spawned++;
      }
    }
    if (this.sparkMesh.instanceColor) this.sparkMesh.instanceColor.needsUpdate = true;
  }

  private spawnCasing(x: number, y: number, z: number, vx: number): void {
    for (let i = 0; i < this.casingPool.length; i++) {
      const c = this.casingPool[i];
      if (!c.active) {
        c.active = true;
        c.x = x;
        c.y = y;
        c.z = z;
        c.vx = vx * (0.6 + Math.random() * 0.6);
        c.vy = 3.5 + Math.random() * 2.5;
        c.vz = (Math.random() - 0.5) * 3;
        c.vrx = 12 + Math.random() * 8;
        c.vry = 8 + Math.random() * 8;
        c.scale = 1;
        c.life = 1.6;
        c.maxLife = 1.6;
        break;
      }
    }
  }

  private spawnShockwave(x: number, y: number, z: number, hexStr: string, maxRadius: number, duration: number): void {
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.65, 1.0, 28),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(hexStr), transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: duration, maxLife: duration, maxRadius });
  }

  private spawnAfterimage(x: number, y: number, z: number, hex: number): void {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 1.75, 0.4),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.55 })
    );
    mesh.position.set(x, y + 0.9, z);
    this.scene.add(mesh);
    this.afterimages.push({ mesh, life: 0.32, maxLife: 0.32 });
  }

  private spawnDebris(x: number, y: number, z: number, hexStr: string, count: number): void {
    if (!this.rapierWorld || !this.rapierModule) return;
    const RAPIER = this.rapierModule;
    for (let i = 0; i < count; i++) {
      const sz = 0.22 + Math.random() * 0.2;
      const body = this.rapierWorld.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, z + (Math.random() - 0.5) * 0.6)
          .setLinvel((Math.random() - 0.5) * 10, 4 + Math.random() * 6, (Math.random() - 0.5) * 8)
          .setAngvel({ x: (Math.random() - 0.5) * 12, y: (Math.random() - 0.5) * 12, z: (Math.random() - 0.5) * 12 })
      );
      this.rapierWorld.createCollider(RAPIER.ColliderDesc.cuboid(sz * 0.5, sz * 0.5, sz * 0.5).setRestitution(0.45), body);
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(sz, sz, sz),
        new THREE.MeshStandardMaterial({ color: new THREE.Color(hexStr), roughness: 0.6, metalness: 0.3 })
      );
      this.debrisGroup.add(mesh);
      this.rapierDebris.push({ body, mesh, life: 2.2 });
    }
  }

  private updateVfx(dt: number): void {
    // Sparks
    for (let i = 0; i < this.sparkPool.length; i++) {
      const p = this.sparkPool[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        this.sparkMesh.setMatrixAt(i, _mat4);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const s = p.scale * (p.life / p.maxLife);
      _pos.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.setScalar(s);
      _mat4.compose(_pos, _quat, _scale);
      this.sparkMesh.setMatrixAt(i, _mat4);
    }
    this.sparkMesh.instanceMatrix.needsUpdate = true;

    // Shell casings
    for (let i = 0; i < this.casingPool.length; i++) {
      const c = this.casingPool[i];
      if (!c.active) continue;
      c.life -= dt;
      if (c.life <= 0) {
        c.active = false;
        _mat4.makeScale(0, 0, 0);
        this.casingMesh.setMatrixAt(i, _mat4);
        continue;
      }
      c.vy += c.gravity * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.z += c.vz * dt;
      if (c.y < 0.06) {
        c.y = 0.06;
        c.vy = -c.vy * 0.42;
        c.vx *= 0.7;
        c.vz *= 0.7;
      }
      c.rx += c.vrx * dt;
      c.ry += c.vry * dt;
      _pos.set(c.x, c.y, c.z);
      _euler.set(c.rx, c.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(c.life < 0.3 ? c.life / 0.3 : 1);
      _mat4.compose(_pos, _quat, _scale);
      this.casingMesh.setMatrixAt(i, _mat4);
    }
    this.casingMesh.instanceMatrix.needsUpdate = true;

    // Shockwaves
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.scene.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const t = 1 - sw.life / sw.maxLife;
        sw.mesh.scale.setScalar(0.3 + t * sw.maxRadius);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.9;
      }
    }

    // Afterimages
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.life -= dt;
      if (a.life <= 0) {
        this.scene.remove(a.mesh);
        a.mesh.geometry.dispose();
        (a.mesh.material as THREE.Material).dispose();
        this.afterimages.splice(i, 1);
      } else {
        (a.mesh.material as THREE.MeshBasicMaterial).opacity = (a.life / a.maxLife) * 0.55;
      }
    }

    this.hitMarkerAlpha = Math.max(0, this.hitMarkerAlpha - dt * 4.5);
    this.shakeAmp = Math.max(0, this.shakeAmp - dt * 1.6);
    this.fovKick = Math.max(0, this.fovKick - dt * 16);
  }

  private syncScene(snap: SimulationSnapshot, dt: number): void {
    // 1. Moving / destructible boxes
    for (const b of snap.boxes) {
      const m = this.boxMeshes.get(b.id);
      if (!m) continue;
      m.visible = !b.destroyed;
      m.position.set(b.x, b.y, b.z);
    }

    // Scroll conveyor texture smoothly
    this.textures.conveyorStripe.offset.x -= dt * 1.1;

    // 2. Players
    const activeIds = new Set<string>();
    const interpAlpha = this.activeMode === 'online' ? Math.min(1, dt * 16) : 1;

    for (const p of snap.players) {
      activeIds.add(p.id);
      let rig = this.playerRigs.get(p.id);
      if (!rig) {
        rig = buildPlayerRig(p.colorHex, this.textures.contactShadow);
        this.scene.add(rig.root);
        this.playerRigs.set(p.id, rig);
      }

      // Smooth position sync
      if (interpAlpha >= 1) {
        rig.root.position.set(p.x, p.y, p.z);
      } else {
        rig.root.position.x += (p.x - rig.root.position.x) * interpAlpha;
        rig.root.position.y += (p.y - rig.root.position.y) * interpAlpha;
        rig.root.position.z += (p.z - rig.root.position.z) * interpAlpha;
      }

      // Paper Flatten squash Z scale!
      const targetScaleZ = p.paperFlatten ? 0.18 : 1.0;
      rig.bodyPivot.scale.z = THREE.MathUtils.damp(rig.bodyPivot.scale.z, targetScaleZ, 16, dt);

      // Crouch / Slide posture
      const targetBodyY = p.sliding ? 0.45 : p.crouching ? 0.65 : 0.9;
      rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 18, dt);

      // Dimension color signal on core & visor (Blue 2D, Violet 3D)
      const dimHex = p.dimMode === '3D' ? 0xa855f7 : 0x38bdf8;
      rig.coreMat.color.setHex(dimHex);
      rig.coreMat.emissive.setHex(dimHex);
      rig.visorMat.color.setHex(p.hitFlashTimer > 0 ? 0xff4444 : dimHex);
      rig.visorMat.emissive.setHex(p.hitFlashTimer > 0 ? 0xff4444 : dimHex);

      // Hit flash armor
      rig.armorMat.emissive.setHex(p.hitFlashTimer > 0 ? 0xef4444 : 0x000000);
      rig.armorMat.emissiveIntensity = p.hitFlashTimer > 0 ? 0.75 : 0;

      // Facing flip (clean 180° Y rotation)
      rig.bodyPivot.rotation.y = p.facing >= 0 ? 0 : Math.PI;

      // Ragdoll tumble on KO or heavy knockback!
      if (!p.alive || p.ragdollTimer > 0) {
        const spin = (this.lastTime * 0.009 + p.ragdollSeed);
        rig.bodyPivot.rotation.z = Math.sin(spin) * 1.45 + 1.2 * (p.facing >= 0 ? -1 : 1);
        rig.leftArm.rotation.z = Math.cos(spin * 1.4) * 1.1;
        rig.rightArm.rotation.z = Math.sin(spin * 1.2) * 1.1;
        rig.leftLeg.rotation.z = Math.sin(spin * 1.5) * 0.9;
        rig.rightLeg.rotation.z = Math.cos(spin * 1.3) * 0.9;
        rig.shadowDisc.visible = p.y < 1.2;
      } else {
        rig.bodyPivot.rotation.z = p.sliding ? 0.65 : p.dashTimer > 0 ? -0.22 : 0;
        // Walk cycle legs
        const speed = Math.hypot(p.vx, p.vz);
        if (p.grounded && speed > 0.6) {
          const swing = Math.sin(snap.elapsed * 14) * Math.min(0.85, speed * 0.085);
          rig.leftLeg.rotation.z = swing;
          rig.rightLeg.rotation.z = -swing;
        } else if (!p.grounded) {
          rig.leftLeg.rotation.z = -0.32;
          rig.rightLeg.rotation.z = 0.28;
        } else {
          rig.leftLeg.rotation.z = 0;
          rig.rightLeg.rotation.z = 0;
        }

        // Aim right arm in 360°
        const localAim = p.facing >= 0 ? p.aimAngle : Math.PI - p.aimAngle;
        rig.rightArm.rotation.z = localAim;
        rig.rightArm.position.x = 0.06 - p.recoilOffset * 0.24;
        rig.leftArm.rotation.z = p.meleeTimer > 0 ? 1.1 : -0.35;
        rig.shadowDisc.visible = true;
      }

      // Parry ring & muzzle flash
      rig.parryRing.visible = p.parryTimer > 0;
      rig.muzzleFlash.visible = p.muzzleFlashTimer > 0;

      // Active weapon mesh update
      const activeW = p.slots[p.activeSlot];
      const desiredWId = activeW && !activeW.boomerangOut ? activeW.weaponId : null;
      if (rig.currentWeaponId !== desiredWId) {
        for (let i = rig.weaponMount.children.length - 1; i >= 0; i--) {
          const child = rig.weaponMount.children[i];
          if (child !== rig.muzzleFlash) rig.weaponMount.remove(child);
        }
        rig.currentWeaponId = desiredWId;
        if (desiredWId) {
          const wMesh = buildWeaponMesh(desiredWId);
          rig.weaponMount.add(wMesh);
        }
      }

      // Afterimage trails
      if (p.afterimageTimer > 0 && Math.random() < 0.35) {
        this.spawnAfterimage(p.x, p.y, p.z, p.dimMode === '3D' ? 0xa855f7 : 0x38bdf8);
      }

      // Grapple tether line
      let gLine = this.grappleLines.get(p.id);
      if (p.grappleActive) {
        if (!gLine) {
          gLine = new THREE.Line(
            new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
            new THREE.LineBasicMaterial({ color: 0x14b8a6 })
          );
          gLine.frustumCulled = false;
          this.scene.add(gLine);
          this.grappleLines.set(p.id, gLine);
        }
        const attr = gLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        attr.setXYZ(0, p.x, p.y + 1.15, p.z);
        attr.setXYZ(1, p.grappleTargetX, p.grappleTargetY, p.grappleTargetZ);
        attr.needsUpdate = true;
        gLine.visible = true;
      } else if (gLine) {
        gLine.visible = false;
      }
    }

    // Remove departed player rigs
    for (const [id, rig] of this.playerRigs.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(rig.root);
        rig.dispose();
        this.playerRigs.delete(id);
      }
    }

    // Local 2D guide plane & Safe-Return Ghost Marker in 3D mode!
    const local = snap.players.find((p) => p.id === this.localPlayerId);
    if (local && this.activeMode !== 'title') {
      const in3D = local.dimMode === '3D';
      this.planeGuideGroup.visible = in3D;
      this.safeReturnGhost.visible = in3D;
      if (in3D) {
        const safe = findSafe2DReturnPos(local.x, local.y, snap.boxes);
        this.safeReturnGhost.position.set(safe.x, safe.y + 0.92, safe.z);
      }

      // Subtle aim laser from active local operative
      this.aimLaser.visible = local.alive;
      const attr = this.aimLaser.geometry.getAttribute('position') as THREE.BufferAttribute;
      const sy = local.y + (local.crouching ? 0.85 : 1.25);
      attr.setXYZ(0, local.x + local.aimDirX * 0.9, sy + local.aimDirY * 0.5, local.z);
      attr.setXYZ(1, local.x + local.aimDirX * 6.5, sy + local.aimDirY * 6.5, local.z);
      attr.needsUpdate = true;
      (this.aimLaser.material as THREE.LineBasicMaterial).color.setHex(in3D ? 0xc084fc : 0x38bdf8);
    } else {
      this.planeGuideGroup.visible = false;
      this.safeReturnGhost.visible = false;
      this.aimLaser.visible = false;
    }

    // 3. Projectiles (InstancedMesh)
    const pCount = Math.min(MAX_PROJECTILES_RENDER, snap.projectiles.length);
    for (let i = 0; i < MAX_PROJECTILES_RENDER; i++) {
      if (i < pCount) {
        const pr = snap.projectiles[i];
        _pos.set(pr.x, pr.y, pr.z);
        const angle = Math.atan2(pr.vy, pr.vx);
        _euler.set(0, 0, angle);
        _quat.setFromEuler(_euler);
        const len = pr.isRail ? 3.2 : pr.crossDim ? 1.5 : 1.05;
        const thk = pr.isRail ? 1.8 : pr.crossDim ? 1.3 : 1.0;
        _scale.set(len, thk, thk);
        _mat4.compose(_pos, _quat, _scale);
        this.projMesh.setMatrixAt(i, _mat4);
        this.projMesh.setColorAt(i, _color.setHex(pr.hex));
      } else {
        _mat4.makeScale(0, 0, 0);
        this.projMesh.setMatrixAt(i, _mat4);
      }
    }
    this.projMesh.instanceMatrix.needsUpdate = true;
    if (this.projMesh.instanceColor) this.projMesh.instanceColor.needsUpdate = true;

    // 4. Dropped & Thrown & Boomerang weapons
    const dIds = new Set<string>();
    for (const dw of snap.droppedWeapons) {
      dIds.add(dw.uid);
      let entry = this.dropMeshes.get(dw.uid);
      if (!entry || entry.weaponId !== dw.weaponId) {
        if (entry) this.scene.remove(entry.group);
        const grp = buildWeaponMesh(dw.weaponId);
        // Subtle glow halo underneath dropped weapons so players immediately spot steals/pickups
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.42, 0.56, 16),
          new THREE.MeshBasicMaterial({ color: WEAPONS[dw.weaponId].hex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -0.22;
        grp.add(ring);
        this.scene.add(grp);
        entry = { group: grp, weaponId: dw.weaponId };
        this.dropMeshes.set(dw.uid, entry);
      }
      entry.group.position.set(dw.x, dw.y + (dw.grounded ? 0.14 + Math.sin(snap.elapsed * 4 + dw.x) * 0.08 : 0), dw.z);
      entry.group.rotation.z = dw.grounded ? 0 : dw.rotZ;
      entry.group.rotation.y = dw.grounded ? snap.elapsed * 1.4 : 0;
    }
    for (const [uid, entry] of this.dropMeshes.entries()) {
      if (!dIds.has(uid)) {
        this.scene.remove(entry.group);
        this.dropMeshes.delete(uid);
      }
    }

    // 5. Portals (permanent & player-placed Portal Gun gates)
    const ptIds = new Set<string>();
    for (const pt of snap.portals) {
      ptIds.add(pt.id);
      let grp = this.portalMeshes.get(pt.id);
      if (!grp) {
        grp = new THREE.Group();
        const hex = pt.color === 'blue' ? 0x38bdf8 : 0xfb923c;
        const outer = new THREE.Mesh(
          new THREE.TorusGeometry(1.15, 0.14, 10, 24),
          new THREE.MeshBasicMaterial({ color: hex })
        );
        const inner = new THREE.Mesh(
          new THREE.CircleGeometry(1.02, 24),
          new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
        );
        grp.add(outer, inner);
        this.scene.add(grp);
        this.portalMeshes.set(pt.id, grp);
      }
      grp.position.set(pt.x, pt.y, pt.z);
      grp.rotation.z = snap.elapsed * (pt.color === 'blue' ? 2.2 : -2.2);
    }
    for (const [id, grp] of this.portalMeshes.entries()) {
      if (!ptIds.has(id)) {
        this.scene.remove(grp);
        this.portalMeshes.delete(id);
      }
    }
  }

  private updateCamera(dt: number): void {
    const snap = this.latestSnapshot;
    if (!snap) return;

    if (this.activeMode === 'title') {
      // Dramatic live title-screen showcase cycling between 2D side-view and 3D swung view!
      this.titleCamAngle += dt * 0.35;
      const swing = (Math.sin(this.titleCamAngle) + 1) * 0.5; // 0..1
      const camX = THREE.MathUtils.lerp(0, 14, swing);
      const camY = THREE.MathUtils.lerp(6.2, 13.5, swing);
      const camZ = THREE.MathUtils.lerp(28, 22, swing);
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(0, 4.0, 0);
      return;
    }

    const local = snap.players.find((p) => p.id === this.localPlayerId) ?? snap.players[0];
    if (!local) return;

    // 0.35s smooth 90-degree Dimension Shift camera swing!
    const targetBlend = local.dimMode === '3D' ? 1 : 0;
    const lambda = 10.5; // ~0.35s settle
    this.camBlend3D = THREE.MathUtils.damp(this.camBlend3D, targetBlend, lambda, dt);
    const b = this.camBlend3D;

    const focusX = local.x;
    const focusY = Math.max(2.0, local.y + 1.5);
    const focusZ = local.z * b;

    // 2D side camera vs 3D tactical oblique camera (~70–90° perceived depth swing!)
    const pos2DX = focusX;
    const pos2DY = focusY + 1.8;
    const pos2DZ = 21.5;

    const pos3DX = focusX + 10.5;
    const pos3DY = focusY + 10.2;
    const pos3DZ = focusZ + 14.5;

    _camGoal.set(
      THREE.MathUtils.lerp(pos2DX, pos3DX, b),
      THREE.MathUtils.lerp(pos2DY, pos3DY, b),
      THREE.MathUtils.lerp(pos2DZ, pos3DZ, b)
    );
    _camTarget.set(focusX, focusY + (1 - b) * 0.4, focusZ);

    if (!this.camInitialized) {
      this.camera.position.copy(_camGoal);
      this.camInitialized = true;
    } else {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 12, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 12, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 12, dt);
    }

    // Apply subtle directional screen shake
    if (this.shakeAmp > 0.01) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeAmp;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeAmp;
    }

    this.camera.lookAt(_camTarget);
    const desiredFov = 48 + this.fovKick + b * 6;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private syncHud(snap: SimulationSnapshot): void {
    const store = useGameStore.getState();
    if (store.screen !== 'playing') return;

    const local = snap.players.find((p) => p.id === this.localPlayerId);
    if (!local) return;

    const now = performance.now();
    const activeW = (idx: 0 | 1) => {
      const s = local.slots[idx];
      if (!s) return null;
      const def = WEAPONS[s.weaponId];
      return {
        weaponId: s.weaponId,
        ammo: s.ammo,
        maxAmmo: s.maxAmmo,
        reloading: s.reloading,
        reloadRatio: s.reloading ? 1 - Math.max(0, s.reloadTimer / def.reloadTime) : 1,
      };
    };

    // World-projected overhead name/HP labels & steal indicator
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    const labels: ProjectedLabel[] = [];
    let stealPrompt: string | null = null;
    let pickupPrompt: string | null = null;

    for (const p of snap.players) {
      if (p.id === local.id || !p.alive) continue;
      const dist = Math.hypot(p.x - local.x, p.y - local.y, p.z - local.z);
      const canSteal = dist < CONSTANTS.STEAL_RANGE && Boolean(p.slots[p.activeSlot]);
      if (canSteal) stealPrompt = `[E] 奪う: ${WEAPONS[p.slots[p.activeSlot]!.weaponId].name}`;

      _projVec.set(p.x, p.y + 2.35, p.z);
      _projVec.project(this.camera);
      if (_projVec.z >= -1 && _projVec.z <= 1) {
        const sx = ((_projVec.x + 1) / 2) * w;
        const sy = ((-_projVec.y + 1) / 2) * h;
        if (sx >= -40 && sx <= w + 40 && sy >= -40 && sy <= h + 40) {
          labels.push({
            id: p.id,
            name: p.name,
            hp: Math.ceil(p.hp),
            maxHp: p.maxHp,
            x: sx,
            y: sy,
            color: p.color,
            dimMode: p.dimMode,
            canSteal,
            unarmed: !p.slots[0] && !p.slots[1],
          });
        }
      }
    }

    if (!stealPrompt) {
      for (const dw of snap.droppedWeapons) {
        if (dw.pickupCooldown > 0) continue;
        if (Math.hypot(dw.x - local.x, dw.y - (local.y + 0.8), dw.z - local.z) < 2.9) {
          pickupPrompt = `[E] 拾う: ${WEAPONS[dw.weaponId].name}`;
          break;
        }
      }
    }

    store.setHud({
      hp: Math.ceil(local.hp),
      maxHp: local.maxHp,
      alive: local.alive,
      respawnTimer: Math.max(0, local.respawnTimer),
      dimMode: local.dimMode,
      dimTimer: Math.max(0, local.dimTimer),
      dimCooldown: Math.max(0, local.dimCooldown),
      paperFlatten: local.paperFlatten,
      backsideBuff: local.backsideBuffTimer > 0,
      activeSlot: local.activeSlot,
      slots: [activeW(0), activeW(1)],
      chargeRatio: local.chargeRatio,
      ko: local.ko,
      deaths: local.deaths,
      steals: local.steals,
      dodges: local.dodges,
      timeRemaining: snap.timeRemaining,
      killLog: snap.killLog,
      minimap: snap.players.map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
        color: p.color,
        isLocal: p.id === local.id,
        dimMode: p.dimMode,
        alive: p.alive,
      })),
      labels,
      banners: store.hud.banners.filter((b) => b.expiresAt > now),
      hitMarkerAlpha: this.hitMarkerAlpha,
      stealPrompt,
      pickupPrompt,
      playerCount: snap.players.length,
      fps: this.measuredFps,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointerup', this.onPointerUp);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('webglcontextlost', this.onContextLost);

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
    this.clearDynamicEntities();
    this.textures.dispose();
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
