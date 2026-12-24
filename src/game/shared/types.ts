export type WeaponId =
  | 'PISTOL'
  | 'SHOTGUN'
  | 'SNIPER'
  | 'SMG'
  | 'REVOLVER'
  | 'RAILGUN'
  | 'GRAPPLE_GUN'
  | 'PORTAL_GUN'
  | 'BOOMERANG_GUN'
  | 'DIMENSION_RIFLE';

export type MapId = 'factory' | 'paper_city' | 'fractured_space';
export type Difficulty = 'EASY' | 'NORMAL' | 'HARD';
export type GraphicsQuality = 'LOW' | 'MEDIUM' | 'HIGH';
export type GameMode = 'local' | 'online' | 'training';
export type ScreenId = 'title' | 'lobby' | 'playing' | 'results' | 'weapons' | 'settings';
export type DimensionMode = '2D' | '3D';

export const CONSTANTS = {
  WORLD_HALF_X: 28,
  WORLD_MAX_Y: 20,
  WORLD_HALF_Z: 7.2,
  SAFE_2D_Z: 0,
  SHIFT_DURATION: 5.0,
  SHIFT_COOLDOWN: 7.0,
  SHIFT_CAMERA_TIME: 0.35,
  PLAYER_RADIUS: 0.45,
  PLAYER_HEIGHT: 1.85,
  PLAYER_CROUCH_HEIGHT: 1.15,
  PLAYER_FLATTEN_Z: 0.14,
  PLAYER_MAX_HP: 100,
  GRAVITY: -29,
  MOVE_SPEED: 9.2,
  MOVE_SPEED_3D: 8.4,
  JUMP_SPEED: 13.0,
  DOUBLE_JUMP_SPEED: 11.6,
  WALL_JUMP_X: 11.5,
  WALL_JUMP_Y: 12.6,
  DASH_SPEED: 20.5,
  DASH_DURATION: 0.18,
  DASH_COOLDOWN: 1.0,
  RESPAWN_TIME: 2.6,
  RAGDOLL_KO_TIME: 2.4,
  BACKSIDE_WINDOW: 3.0,
  DODGE_WINDOW: 0.25,
  CRUSH_RADIUS: 3.8,
  CRUSH_IMMUNITY: 3.5,
  STEAL_RANGE: 3.0,
  PARRY_WINDOW: 0.28,
  PARRY_COOLDOWN: 0.9,
  MAX_PLAYERS: 8,
  FIXED_DT: 1 / 60,
} as const;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  nameJa: string;
  shortDesc: string;
  damage: number;
  fireRate: number; // shots per second
  projectileSpeed: number;
  magSize: number;
  reloadTime: number;
  recoil: number;
  range: number;
  knockback: number;
  stealVulnerability: number; // 0..1 higher = easier to steal/disarm
  spread: number; // radians
  pellets: number;
  pierce: number;
  ricochet: number;
  chargeTime: number; // 0 if instant
  automatic: boolean;
  special: string;
  color: string;
  hex: number;
}

export interface WeaponInstance {
  uid: string;
  weaponId: WeaponId;
  ammo: number;
  maxAmmo: number;
  reloading: boolean;
  reloadTimer: number;
  cooldown: number;
  boomerangOut?: boolean;
}

export interface PlayerInput {
  moveX: number; // -1..1
  moveZ: number; // -1..1 (used in 3D)
  jumpPressed: boolean;
  jumpHeld: boolean;
  crouch: boolean;
  dashPressed: boolean;
  shiftPressed: boolean;
  shootHeld: boolean;
  shootPressed: boolean;
  shootReleased: boolean;
  reloadPressed: boolean;
  interactPressed: boolean; // E: pickup / steal
  throwPressed: boolean; // F: throw weapon
  parryPressed: boolean; // V / Right click
  flattenHeld: boolean; // Q / C in 3D
  slotSwitch?: 0 | 1; // 1 / 2
  aimX: number; // world dir X
  aimY: number; // world dir Y
  aimZ: number; // world dir Z
  aimAngle: number; // radians in XY (2D) or yaw
}

export interface PlayerState {
  id: string;
  name: string;
  isBot: boolean;
  botDifficulty?: Difficulty;
  color: string;
  colorHex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  facing: number; // 1 or -1
  aimAngle: number;
  aimDirX: number;
  aimDirY: number;
  aimDirZ: number;
  grounded: boolean;
  wallSlideDir: number; // -1 left wall, 1 right wall, 0 none
  jumpsLeft: number;
  crouching: boolean;
  sliding: boolean;
  slideTimer: number;
  dashTimer: number;
  dashCooldown: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  invulnTimer: number;
  stunTimer: number;
  ragdollTimer: number;
  ragdollSeed: number;
  // Dimension shift
  dimMode: DimensionMode;
  dimTimer: number; // remaining 3D time (0..5)
  dimCooldown: number; // cooldown after 3D ends (0..7)
  paperFlatten: boolean;
  afterimageTimer: number;
  backsideBuffTimer: number; // active after shifting behind enemy & returning to 2D
  lastShiftTime: number;
  lastReturnX: number;
  crushImmunityTimer: number;
  // Combat & Steal
  slots: [WeaponInstance | null, WeaponInstance | null];
  activeSlot: 0 | 1;
  chargeRatio: number; // for Railgun
  charging: boolean;
  parryTimer: number;
  parryCooldown: number;
  stealAnimTimer: number;
  meleeTimer: number;
  meleeCombo: number;
  recoilOffset: number;
  muzzleFlashTimer: number;
  hitFlashTimer: number;
  poise: number;
  // Grapple
  grappleActive: boolean;
  grappleTargetX: number;
  grappleTargetY: number;
  grappleTargetZ: number;
  grappleTargetId: string | null;
  grappleKind: 'none' | 'terrain' | 'player' | 'weapon';
  // Score
  ko: number;
  deaths: number;
  steals: number;
  dodges: number;
  // Portals placed by this player
  portalCooldown: number;
  // Last attacker for KO attribution
  lastAttackerId: string | null;
  lastWeaponName: string;
  // Internal bot state
  botThinkTimer?: number;
  botStrafeDir?: number;
  botTargetId?: string | null;
  botWantShiftTimer?: number;
  // Reconnection token (server only, stripped from snapshots)
  connected?: boolean;
}

export interface DroppedWeapon {
  uid: string;
  weaponId: WeaponId;
  ammo: number;
  maxAmmo: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  vRotZ: number;
  thrownById: string | null;
  isThrown: boolean;
  isBoomerang: boolean;
  boomerangReturn: boolean;
  boomerangTimer: number;
  grounded: boolean;
  pickupCooldown: number;
  lifetime: number;
}

export interface Projectile {
  id: string;
  ownerId: string;
  weaponId: WeaponId;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  pierceLeft: number;
  ricochetLeft: number;
  hitIds: string[];
  color: string;
  hex: number;
  crossDim: boolean; // DIMENSION_RIFLE
  portalColor?: 'blue' | 'orange';
  portalUsed?: boolean;
  isRail?: boolean;
  isHeavy?: boolean;
  ownerDim: DimensionMode;
  curvePhase: number;
}

export interface PortalNode {
  id: string;
  ownerId: string;
  color: 'blue' | 'orange';
  x: number;
  y: number;
  z: number;
  normalX: number;
  normalY: number;
  linkedId: string | null;
  permanent?: boolean;
}

export interface MapBox {
  id: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  kind:
    | 'ground'
    | 'platform'
    | 'wall'
    | 'container'
    | 'conveyor'
    | 'elevator'
    | 'paper_wall'
    | 'paper_gap_wall'
    | 'shifting_wall'
    | 'destructible'
    | 'pillar';
  color: string;
  accent?: string;
  // Moving params
  baseX?: number;
  baseY?: number;
  baseZ?: number;
  moveAmpX?: number;
  moveAmpY?: number;
  moveAmpZ?: number;
  moveSpeed?: number;
  movePhase?: number;
  conveyorSpeed?: number;
  // Destructible
  hp?: number;
  maxHp?: number;
  destroyed?: boolean;
  respawnTimer?: number;
  // Current velocity (for platform carry)
  vx?: number;
  vy?: number;
  vz?: number;
  // Allow 3D thin passage
  thinForFlatten?: boolean;
  blocks2DOnly?: boolean;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  ambientSky: string;
  ambientGround: string;
  keyLightColor: string;
  boxes: MapBox[];
  portals: PortalNode[];
  spawnPoints: Array<{ x: number; y: number; z: number }>;
  weaponSpawns: Array<{ x: number; y: number; z: number; weaponId: WeaponId }>;
}

export interface KillLogEntry {
  id: string;
  killerName: string;
  victimName: string;
  weaponName: string;
  tag?: string; // 'BACKSIDE', 'DISARM', 'CRUSH', 'THROW', 'RAIL'
  timestamp: number;
  killerColor: string;
  victimColor: string;
}

export type GameEventType =
  | 'shot'
  | 'hit'
  | 'ko'
  | 'shift'
  | 'dodge'
  | 'backside'
  | 'crush'
  | 'steal'
  | 'disarm'
  | 'parry'
  | 'explosion'
  | 'portal'
  | 'reload'
  | 'pickup'
  | 'throw'
  | 'bounce'
  | 'crate_break'
  | 'melee'
  | 'grapple';

export interface GameEvent {
  type: GameEventType;
  x: number;
  y: number;
  z: number;
  nx?: number;
  ny?: number;
  nz?: number;
  color?: string;
  weaponId?: WeaponId;
  actorId?: string;
  targetId?: string;
  label?: string;
  damage?: number;
  radius?: number;
}

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  weaponId: WeaponId;
  matchMinutes: 3 | 4 | 5;
  cpuCount: number; // 0..7
  cpuDifficulty: Difficulty;
  cpuBackfill: boolean;
  roomCode?: string;
  playerName: string;
}

export interface RoomInfo {
  code: string;
  mapId: MapId;
  matchMinutes: 3 | 4 | 5;
  cpuBackfill: boolean;
  cpuDifficulty: Difficulty;
  playerCount: number;
  maxPlayers: number;
  phase: 'lobby' | 'playing' | 'results';
  hostId: string;
  members: Array<{ id: string; name: string; isBot: boolean; color: string; weaponId: WeaponId }>;
}

export interface SimulationSnapshot {
  tick: number;
  timeRemaining: number;
  elapsed: number;
  phase: 'lobby' | 'playing' | 'results';
  mapId: MapId;
  players: PlayerState[];
  droppedWeapons: DroppedWeapon[];
  projectiles: Projectile[];
  portals: PortalNode[];
  boxes: MapBox[];
  killLog: KillLogEntry[];
  events: GameEvent[];
}
