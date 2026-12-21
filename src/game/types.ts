export interface Vec2 {
  x: number;
  y: number;
}

export type WeaponId =
  | 'rocket'
  | 'blackhole'
  | 'solar'
  | 'crescent'
  | 'meteor'
  | 'satellite'
  | 'wormhole'
  | 'comet'
  | 'space_bat'
  | 'gravity_hand'
  | 'orbit'
  | 'splitter'
  | 'white_hole'
  | 'telescope';

export type MapId =
  | 'orbital'
  | 'rotating_belt'
  | 'broken_planet'
  | 'shattered_belt'
  | 'orbital_highway'
  | 'collision_zone'
  | 'saturn_ring'
  | 'lost_station'
  | 'binary_star'
  | 'dead_moon'
  | 'event_horizon'
  | 'hollow_planet'
  | 'custom';

export type GameMode =
  | 'quick'
  | 'survival'
  | 'free'
  | 'training'
  | 'tutorial'
  | 'meteor_ball'
  | 'orbit_race'
  | 'destruction_battle'
  | 'cosmic_chaos'
  | 'meteor_survival'
  | 'custom_battle'
  | 'sandbox';

export type Difficulty = 'easy' | 'normal' | 'hard';

export type QualityLevel = 'POTATO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'ULTRA';

export type AsteroidKind =
  | 'static'
  | 'rotating'
  | 'moving'
  | 'destructible'
  | 'ice'
  | 'meteor'
  | 'fragile'
  | 'magnet'
  | 'bounce'
  | 'heavy'
  | 'unbreakable'
  | 'crystal'
  | 'uranium'
  | 'antigravity'
  | 'dark_matter'
  | 'hollow'
  | 'moon';

export type AsteroidMaterial =
  | 'rock'
  | 'iron'
  | 'ice'
  | 'metal'
  | 'crystal'
  | 'uranium'
  | 'antigravity'
  | 'dark_matter'
  | 'hollow'
  | 'rubber'
  | 'dense'
  | 'core';

export type MoveState = 'ATTACHED' | 'FREE_SPACE' | 'ORBITING' | 'RAGDOLL' | 'RESPAWNING';

export type DisasterKind =
  | 'meteor_shower'
  | 'solar_storm'
  | 'black_hole'
  | 'planet_collision'
  | 'zero_gravity'
  | 'new_planet'
  | 'moon_fall'
  | 'chain_collision'
  | 'solar_wind'
  | 'gravity_shift'
  | 'crystal_rain'
  | 'space_freeze'
  | 'second_universe';

export type SpecialKoType =
  | 'METEOR_KO'
  | 'CHAIN_REACTION'
  | 'ORBITAL_STRIKE'
  | 'PLANET_BREAKER'
  | 'LONG_SHOT'
  | 'RETURN_TO_SENDER'
  | 'COSMIC_DOMINO'
  | 'LAST_HOPE';

export type SupplyItemType =
  | 'medkit'
  | 'fuel_tank'
  | 'gravity_battery'
  | 'coolant'
  | 'space_shield'
  | 'mass_capsule'
  | 'light_capsule'
  | 'observation_data';

export type SandboxTool =
  | 'select'
  | 'move'
  | 'rotate'
  | 'scale'
  | 'push'
  | 'spin'
  | 'delete'
  | 'duplicate'
  | 'freeze'
  | 'destroy'
  | 'orbit'
  | 'device_place'
  | 'device_delete'
  | 'device_rotate'
  | 'device_duplicate'
  | 'device_toggle';

export type DeviceType =
  | 'thruster'
  | 'gyroscope'
  | 'control_core'
  | 'shield_generator'
  | 'gravity_generator'
  | 'tractor_beam'
  | 'energy_core'
  | 'repair_module';

export type DeviceGravityMode = 'attract' | 'repel' | 'off';
export type DeviceGyroMode = 'stabilize' | 'cw' | 'ccw' | 'stop';

export interface AsteroidDevice {
  id: string;
  type: DeviceType;
  asteroidId: string;
  ownerId: string | null;
  teamId?: string | null;
  hp: number;
  maxHp: number;
  mass: number;
  localX: number;
  localY: number;
  localAngle: number;
  energyCost: number;
  active: boolean;
  cooldown: number;
  fuel?: number;
  maxFuel?: number;
  burnTime?: number;
  overheated?: boolean;
  energy?: number;
  maxEnergy?: number;
  shield?: number;
  maxShield?: number;
  lastShieldHitAt?: number;
  gravityMode?: DeviceGravityMode;
  gyroMode?: DeviceGyroMode;
  tractorTargetId?: string | null;
  firing?: boolean;
}

export interface DeviceCapsuleState {
  id: string;
  type: DeviceType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  ttl: number;
}

export interface CustomMapDevice {
  id: string;
  type: DeviceType;
  asteroidId: string;
  teamId?: string | null;
  localX: number;
  localY: number;
  localAngle: number;
  active?: boolean;
  gravityMode?: DeviceGravityMode;
  gyroMode?: DeviceGyroMode;
}

export type ScreenState =
  | 'TITLE'
  | 'PLAY_HUB'
  | 'LOBBY'
  | 'WEAPONS'
  | 'SETTINGS'
  | 'HOW_TO_PLAY'
  | 'CUSTOM_MAPS'
  | 'RECORDS'
  | 'REPLAY'
  | 'PLAYING'
  | 'RESULTS';

export interface AsteroidState {
  id: string;
  kind: AsteroidKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  omega: number;
  /** Local polygon vertices normalized so outward edge normal is (dy, -dx). */
  localVertices: Vec2[];
  /** Bounding radius for broad-phase culling and collision */
  radius: number;
  /** Base position for moving asteroids */
  baseX: number;
  baseY: number;
  moveAmpX: number;
  moveAmpY: number;
  moveSpeed: number;
  movePhase: number;
  /** Durability */
  hp: number;
  maxHp: number;
  color: string;
  rimColor: string;
  craterSeed: number;
  isFragment?: boolean;
  /** v1.1 physical properties */
  mass?: number;
  material?: AsteroidMaterial;
  splitDepth?: number;
  maxSpeed?: number;
  damageScale?: number;
  breakable?: boolean;
  attachable?: boolean;
  orbitable?: boolean;
  magnetRadius?: number;
  bouncePower?: number;
  /** True for meteors/boulders that can be blasted and hurled at enemies by shots */
  knockable?: boolean;
  /** True for arena meteor balls that respawn when knocked out-of-bounds */
  isArenaMeteor?: boolean;
  /** Player who last launched this rock (gets damage & KO credit for 8s) */
  launchedById?: string | null;
  launchTimer?: number;
  launchGrace?: number;
  lastHitAt?: number;
  /** Tracks recent impact timestamps per player ID to prevent multi-frame hits */
  playerHitCooldowns?: Record<string, number>;
  /** For meteors/small shards with finite lifespan */
  ttl?: number;
  /** v1.3 Living Universe physical & chain-tracking fields */
  inertia?: number;
  friction?: number;
  restitution?: number;
  innerMaterial?: AsteroidMaterial;
  coreMaterial?: AsteroidMaterial;
  frozen?: boolean;
  isHollow?: boolean;
  innerRadius?: number;
  hollowEntranceAngles?: number[];
  /** Uranium energy explosion fuse */
  uraniumFuse?: number;
  uraniumChainDepth?: number;
  /** Anti-gravity / dark matter local field radius */
  fieldRadius?: number;
  /** Chain KO attribution history */
  originalAttackerId?: string | null;
  chainCount?: number;
  chainPath?: string[];
  lastWeaponId?: WeaponId;
  attackOriginX?: number;
  attackOriginY?: number;
  /** Sandbox optional orbital anchor */
  orbitCenterId?: string | null;
  orbitDist?: number;
  orbitAngVel?: number;
  orbitCurAngle?: number;
  /** Last player who was standing on this asteroid (for PLANET BREAKER) */
  lastAttachedPlayerId?: string | null;
  lastAttachedAt?: number;
  /** Ring-current flow (Saturn Ring map) */
  isStreamMeteor?: boolean;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  isCpu: boolean;
  difficulty: Difficulty;
  weaponId: WeaponId;

  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Visual body angle (feet point along -up = down). */
  angle: number;
  aimAngle: number;
  facing: 1 | -1;

  /** Explicit mutually-exclusive movement state */
  moveState: MoveState;

  /** Precision gravity adhesion state */
  adhesionOn: boolean;
  attachedAsteroidId: string | null;
  attachedEdgeIndex: number;
  edgeDist: number;
  edgeLockTimer: number;
  lockedFromEdge: number;
  normalX: number;
  normalY: number;
  detachCooldown: number;
  grounded: boolean;
  /** Sliding velocity for ICE asteroids */
  iceSlideVel?: number;

  /** v1.1 Orbit movement state */
  orbitAsteroidId: string | null;
  orbitRadius: number;
  orbitDir: 1 | -1;
  orbitAngle: number;
  orbitSpeed: number;
  orbitCooldown: number;

  /** Combat stats */
  hp: number;
  maxHp: number;
  kos: number;
  deaths: number;
  lives: number;
  damageDealt: number;
  eliminated: boolean;
  lastAttackerId: string | null;
  lastHitAt: number;
  respawnTimer: number;
  invulnTimer: number;

  /** Cooldowns and timers */
  fireCooldown: number;
  skillCooldown: number;
  skillMaxCooldown: number;
  dashCooldown: number;
  dashTimer: number;

  /** Weapon-specific states */
  boostTimer: number;
  solarHeat: number; // 0..3
  slowTimer: number;
  portalBoostTimer: number;
  portalCooldown: number;
  meteorChargeTimer: number;
  meteorDashDirX: number;
  meteorDashDirY: number;
  cometDashTimer: number;
  hammerSwingTimer: number;
  hammerSwingAngle: number;
  batSwingTimer?: number;
  batSwingAngle?: number;
  grabbedAsteroidId?: string | null;
  orbitingMeteorIds?: string[];
  orbitReleaseQueue?: number;
  orbitReleaseTimer?: number;

  /** Race progress */
  checkpointIndex?: number;
  raceFinishedAt?: number | null;

  /** Satellite state */
  satX: number;
  satY: number;
  satOrbitAngle: number;
  satTargetAsteroidId: string | null;
  satControlTimer: number;
  satAutoFireCooldown: number;

  /** Ragdoll state */
  ragdollTimer: number;
  ragdollSeverity: 'none' | 'stumble' | 'full';
  ragdollSpin: number;

  /** Visual locomotion phase */
  walkPhase: number;
  afterimageTimer: number;
  hitFlashTimer: number;

  /** Last processed input sequence for client reconciliation */
  lastInputSeq: number;
  connected: boolean;

  /** v1.3 Living Universe additions */
  buffs?: Partial<Record<SupplyItemType, number>>;
  shieldActive?: boolean;
  emergencyThrusterCooldown?: number;
  emergencyThrusterUsedThisRagdoll?: boolean;
  ragdollElapsed?: number;
  wallKickWindow?: number;
  lastOrbitExitAt?: number;
  lastOutOfBoundsRescueAt?: number;
  nearOutOfBoundsFlag?: boolean;
  invincible?: boolean;
  inShadow?: boolean;
  inStarHeat?: boolean;
  attachedInnerWall?: boolean;
  /** TELESCOPE special weapon states */
  observationTimer?: number;
  observationEmpowered?: boolean;
  orbitAngleAccum?: number;
  orbitLapsThisMatch?: number;
  /** v1.4 Asteroid Engine: device inventory & piloting state */
  deviceInventory?: DeviceType[];
  selectedDeviceSlot?: number;
  pilotingAsteroidId?: string | null;
  pilotingCoreId?: string | null;
  slingshotBoost?: number;
  slingshotExitVx?: number;
  slingshotExitVy?: number;
}

export type ProjectileKind =
  | 'rocket'
  | 'gravity_orb'
  | 'solar_bolt'
  | 'solar_empowered'
  | 'crescent'
  | 'satellite_laser'
  | 'wormhole_orb'
  | 'comet_bolt'
  | 'splitter_slash'
  | 'white_hole_orb'
  | 'star_shot';

export interface ProjectileState {
  id: string;
  ownerId: string;
  kind: ProjectileKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  ttl: number;
  maxTtl: number;
  returning?: boolean;
  hitIds: string[];
  portalCooldown: number;
  color: string;
  angle: number;
  orbitAsteroidId?: string;
  orbitAngle?: number;
  orbitDir?: number;
  reflectionsLeft?: number;
  originX?: number;
  originY?: number;
  weaponId?: WeaponId;
  empowered?: boolean;
  asteroidDamage?: number;
  prevX?: number;
  prevY?: number;
}

export interface HazardField {
  id: string;
  kind:
    | 'singularity'
    | 'disaster_black_hole'
    | 'solar_flare'
    | 'ice_trail'
    | 'shockwave'
    | 'repulsion_field'
    | 'gravity_shift'
    | 'space_freeze'
    | 'event_horizon'
    | 'uranium_blast';
  ownerId: string | null;
  x: number;
  y: number;
  radius: number;
  strength: number;
  damage: number;
  ttl: number;
  maxTtl: number;
  color: string;
}

export interface PortalPair {
  id: string;
  ownerId: string;
  ax: number;
  ay: number;
  anx: number;
  any: number;
  bx: number;
  by: number;
  bnx: number;
  bny: number;
  radius: number;
  ttl: number;
  maxTtl: number;
}

export interface RaceCheckpoint {
  x: number;
  y: number;
  radius: number;
  asteroidId?: string;
}

export interface TutorialState {
  stepIndex: number;
  completedIds: string[];
  allDone: boolean;
  walkDistance: number;
  sawDetach: boolean;
  sawJump: boolean;
  sawRecoil: boolean;
  sawOrbit: boolean;
  sawMeteorLaunch: boolean;
  sawAsteroidBreak: boolean;
}

export interface DisasterState {
  active: DisasterKind | null;
  warning: DisasterKind | null;
  warningTimer: number;
  activeTimer: number;
  nextTimer: number;
  windDirX: number;
  windDirY: number;
  bannerText: string;
}

export interface StarLight {
  id: string;
  x: number;
  y: number;
  radius: number;
  intensity: number;
  gravityStrength?: number;
  color: string;
}

export interface SupplyItemState {
  id: string;
  type: SupplyItemType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  ttl: number;
  warningTimer: number; // >0 means spawning preview only
  portalCooldown: number;
}

export interface InputState {
  seq: number;
  move: number; // -1..1
  moveY: number; // -1..1
  aimAngle: number;
  aimDist: number;
  jump: boolean;
  fire: boolean;
  skill: boolean;
  dash: boolean;
  toggleAdhesion: boolean;
  orbitToggle: boolean;
  adhesionWanted?: boolean;
  emergencyThrust?: boolean;
  surfaceGrab?: boolean;
  /** v1.4 Asteroid Engine pilot & device controls */
  pilotToggle?: boolean;
  pilotThrust?: number; // -1 (reverse) .. 1 (forward)
  pilotTurn?: number; // -1 (CCW) .. 1 (CW)
  pilotBrake?: boolean;
  placeDevice?: boolean;
  placeAngle?: number;
  cycleDeviceSlot?: boolean;
  toggleDeviceActive?: boolean;
}

export interface MatchConfig {
  mode: GameMode;
  mapId: MapId;
  maxPlayers: number;
  cpuFill: boolean;
  cpuDifficulty: Difficulty;
  disastersEnabled: boolean;
  trainingNoCooldown: boolean;
  trainingCpuCount: number;
  itemsEnabled?: boolean;
  customMapData?: CustomMapData;
  timeLimitSeconds?: number;
  sandbox?: boolean;
  sandboxOutOfBounds?: boolean;
}

export interface DamageEvent {
  id: string;
  x: number;
  y: number;
  amount: number;
  targetId: string;
  attackerId: string | null;
  isCrit: boolean;
  color: string;
}

export interface SimEvent {
  type:
    | 'shoot'
    | 'skill'
    | 'hit'
    | 'ko'
    | 'explosion'
    | 'attach'
    | 'detach'
    | 'edge_snap'
    | 'jump'
    | 'dash'
    | 'portal'
    | 'disaster_warn'
    | 'disaster_start'
    | 'asteroid_break'
    | 'ragdoll_bounce'
    | 'victory'
    | 'defeat'
    | 'catch'
    | 'orbit_enter'
    | 'orbit_exit'
    | 'meteor_clash'
    | 'checkpoint'
    | 'special_ko'
    | 'item_pickup'
    | 'item_spawn'
    | 'reflect'
    | 'uranium_warn'
    | 'uranium_blast'
    | 'shield_block'
    | 'emergency_thrust'
    | 'surface_grab'
    | 'wall_kick'
    | 'orbit_lap'
    | 'observation_end'
    | 'device_placed'
    | 'device_destroyed'
    | 'device_pickup'
    | 'shield_break'
    | 'pilot_enter'
    | 'pilot_exit'
    | 'slingshot_boost';
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  color?: string;
  weaponId?: WeaponId;
  playerId?: string;
  attackerId?: string | null;
  targetId?: string;
  amount?: number;
  disaster?: DisasterKind;
  radius?: number;
  text?: string;
  specialKos?: SpecialKoType[];
  itemType?: SupplyItemType;
  chainCount?: number;
  distance?: number;
  longRangeMeteor?: boolean;
}

export interface WorldState {
  tick: number;
  timeElapsed: number;
  timeRemaining: number;
  phase: 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  countdown: number;
  winnerId: string | null;
  boundsRadius: number;
  config: MatchConfig;
  asteroids: AsteroidState[];
  players: PlayerState[];
  projectiles: ProjectileState[];
  fields: HazardField[];
  portals: PortalPair[];
  disaster: DisasterState;
  nextEntityId: number;
  zeroGravityOverride: boolean;
  checkpoints?: RaceCheckpoint[];
  tutorial?: TutorialState;
  meteorBallSpawnTimer?: number;
  /** v1.3 Living Universe world state */
  stars?: StarLight[];
  items?: SupplyItemState[];
  itemSpawnTimer?: number;
  customSpawns?: Vec2[];
  universeExpanded?: boolean;
  streamMeteorTimer?: number;
  sandboxPaused?: boolean;
  sandboxTimeScale?: number;
  /** v1.4 Asteroid Engine world state */
  devices?: AsteroidDevice[];
  deviceCapsules?: DeviceCapsuleState[];
  deviceCapsuleTimer?: number;
  devicesEnabled?: boolean;
  sandboxInfiniteFuel?: boolean;
  sandboxInfiniteEnergy?: boolean;
  sandboxDeviceInvincible?: boolean;
}

export interface RoomMemberInfo {
  id: string;
  name: string;
  color: string;
  weaponId: WeaponId;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  ping: number;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  config: MatchConfig;
  members: RoomMemberInfo[];
  startTime: number | null;
}

export interface WeaponMasteryEntry {
  xp: number;
  kos: number;
  uses: number;
}

export interface PlayerRecords {
  meteorKos: number;
  chainKos: number;
  longestShot: number;
  maxSpeed: number;
  maxChainCount: number;
  asteroidsDestroyed: number;
  orbitUses: number;
  specialKoCounts: Partial<Record<SpecialKoType, number>>;
  achievements: string[];
  titles: string[];
  mastery: Partial<Record<WeaponId, WeaponMasteryEntry>>;
  /** TELESCOPE unlock progress records */
  longRangeMeteorKos?: number;
  orbitLaps?: number;
}

export interface PlayerProgress {
  totalKOs: number;
  wins: number;
  matchesPlayed: number;
  playTimeSeconds: number;
  unlockedWeapons: WeaponId[];
  selectedWeapon: WeaponId;
  playerName: string;
  playerColor: string;
  records?: PlayerRecords;
  activeTitle?: string;
}

export interface Keybinds {
  orbit: string;
  adhesion: string;
  dash: string;
  jump: string;
  grab?: string;
  pilot?: string;
  placeDevice?: string;
  toggleDevice?: string;
}

export interface GameSettings {
  masterVolume: number;
  seVolume: number;
  bgmVolume: number;
  quality: QualityLevel;
  showDamageNumbers: boolean;
  screenShake: boolean;
  showHitboxes: boolean;
  cameraFollowRotation: boolean;
  autoTouchControls: boolean;
  controlMode: 'auto' | 'desktop' | 'touch';
  debugMode?: boolean;
  keybinds?: Keybinds;
  replayEnabled?: boolean;
}

export interface ReplayPlayerFrame {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  angle: number;
  aimAngle: number;
  hp: number;
  ragdoll: boolean;
  alive: boolean;
}

export interface ReplayAsteroidFrame {
  id: string;
  x: number;
  y: number;
  angle: number;
  radius: number;
  color: string;
  rimColor: string;
  verts: Vec2[];
}

export interface ReplayFrame {
  t: number;
  camX: number;
  camY: number;
  camZoom: number;
  camAngle: number;
  players: ReplayPlayerFrame[];
  asteroids: ReplayAsteroidFrame[];
  projectiles: Array<{ x: number; y: number; r: number; color: string }>;
}

export interface BestMomentClip {
  label: string;
  score: number;
  focusPlayerId: string | null;
  recordedAt: number;
  frames: ReplayFrame[];
}

export interface CustomMapAsteroid {
  id: string;
  x: number;
  y: number;
  radius: number;
  sides: number;
  angle: number;
  omega: number;
  vx: number;
  vy: number;
  mass: number;
  hp: number;
  maxHp: number;
  friction: number;
  restitution: number;
  material: AsteroidMaterial;
  breakable: boolean;
  attachable: boolean;
  frozen: boolean;
  isHollow: boolean;
  localVertices?: Vec2[];
}

export interface CustomMapData {
  id: string;
  name: string;
  author: string;
  background: string;
  boundsRadius: number;
  stars: StarLight[];
  asteroids: CustomMapAsteroid[];
  spawns: Vec2[];
  gravityWells: Array<{
    id: string;
    x: number;
    y: number;
    radius: number;
    strength: number;
    isBlackHole: boolean;
  }>;
  disastersEnabled: boolean;
  itemsEnabled: boolean;
  enabledDisasters: DisasterKind[];
  devices?: CustomMapDevice[];
  updatedAt: number;
}

export interface HudPlayerSnapshot {
  id: string;
  name: string;
  color: string;
  isCpu: boolean;
  weaponId: WeaponId;
  hp: number;
  maxHp: number;
  kos: number;
  deaths: number;
  lives: number;
  damageDealt: number;
  eliminated: boolean;
  adhesionOn: boolean;
  moveState: MoveState;
  speed: number;
  orbitSpeed: number;
  canOrbit: boolean;
  orbitAnchorWarning: boolean;
  skillCooldown: number;
  skillMaxCooldown: number;
  dashCooldown: number;
  solarHeat: number;
  ragdoll: boolean;
  respawnTimer: number;
  x: number;
  y: number;
  connected: boolean;
  checkpointIndex: number;
  buffs?: Array<{ type: SupplyItemType; remaining: number }>;
  shieldActive?: boolean;
  emergencyThrusterCooldown?: number;
  observationActive?: boolean;
  observationTimer?: number;
  observationEmpowered?: boolean;
  inShadow?: boolean;
  /** v1.4 Asteroid Engine HUD state */
  deviceInventory?: DeviceType[];
  selectedDeviceSlot?: number;
  pilotingAsteroidId?: string | null;
  pilotingCoreId?: string | null;
  canPilot?: boolean;
  slingshotBoost?: number;
}

export interface HudSnapshot {
  phase: 'COUNTDOWN' | 'PLAYING' | 'ENDED';
  countdown: number;
  timeRemaining: number;
  mode: GameMode;
  mapId: MapId;
  winnerId: string | null;
  localId: string;
  players: HudPlayerSnapshot[];
  disasterWarning: DisasterKind | null;
  disasterActive: DisasterKind | null;
  disasterBanner: string;
  disasterTimer: number;
  zeroGravityOverride: boolean;
  outOfBoundsDist: number;
  ping: number;
  isOnline: boolean;
  connectionStatus: 'offline' | 'connected' | 'reconnecting' | 'disconnected';
  killFeed: Array<{ id: string; text: string; color: string; ttl: number }>;
  trainingNoCooldown: boolean;
  checkpointCount: number;
  tutorial?: TutorialState;
  fps?: number;
  asteroidCount?: number;
  fragmentCount?: number;
  /** v1.3 HUD info */
  specialKoBanner?: { label: string; sub: string; color: string; ttl: number } | null;
  recentChainCount?: number;
  inspectedMaterial?: { name: string; hp: number; maxHp: number; color: string } | null;
  boundsRadius?: number;
  sandboxPaused?: boolean;
  sandboxTimeScale?: number;
  /** v1.4 Asteroid Engine pilot HUD summary */
  devicesEnabled?: boolean;
  deviceCount?: number;
  pilotInfo?: {
    asteroidId: string;
    hp: number;
    maxHp: number;
    mass: number;
    speed: number;
    omega: number;
    fuel: number;
    maxFuel: number;
    energy: number;
    maxEnergy: number;
    shield: number;
    maxShield: number;
    attachedDevices: number;
    thrusterCount: number;
    hasGyro: boolean;
    thrustDirX: number;
    thrustDirY: number;
  } | null;
  sandboxInfiniteFuel?: boolean;
  sandboxInfiniteEnergy?: boolean;
  sandboxDeviceInvincible?: boolean;
}

export const PLAYER_COLORS = [
  '#38BDF8',
  '#F97316',
  '#A78BFA',
  '#34D399',
  '#FB7185',
  '#FACC15',
  '#60A5FA',
  '#F472B6',
];

export const QUALITY_PRESETS: Record<
  QualityLevel,
  {
    dprMax: number;
    stars: number;
    nebula: boolean;
    maxParticles: number;
    glow: boolean;
    afterimages: boolean;
    maxRagdolls: number;
  }
> = {
  POTATO: { dprMax: 1, stars: 40, nebula: false, maxParticles: 40, glow: false, afterimages: false, maxRagdolls: 2 },
  LOW: { dprMax: 1, stars: 90, nebula: false, maxParticles: 100, glow: false, afterimages: false, maxRagdolls: 4 },
  MEDIUM: { dprMax: 1.5, stars: 160, nebula: true, maxParticles: 200, glow: true, afterimages: true, maxRagdolls: 6 },
  HIGH: { dprMax: 2, stars: 260, nebula: true, maxParticles: 340, glow: true, afterimages: true, maxRagdolls: 8 },
  ULTRA: { dprMax: 2.5, stars: 380, nebula: true, maxParticles: 520, glow: true, afterimages: true, maxRagdolls: 8 },
};
