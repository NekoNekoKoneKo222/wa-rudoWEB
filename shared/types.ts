export const WORLD_WIDTH = 1600;
export const WORLD_HEIGHT = 900;
export const PLAYER_WIDTH = 34;
export const PLAYER_HEIGHT = 68;
export const PLAYER_MAX_HP = 100;
export const PLAYER_MAX_CHALK = 100;
export const CHALK_REGEN_PER_SEC = 5;
export const MAX_DRAWINGS_PER_PLAYER = 8;
export const DRAWING_LIFETIME_SEC = 15;
export const ERASER_COOLDOWN_SEC = 6;
export const RESPAWN_TIME_SEC = 3;
export const INVINCIBLE_AFTER_RESPAWN_SEC = 1.5;
export const TICK_RATE = 60;
export const FIXED_DT = 1 / TICK_RATE;
export const MAX_PLAYERS_PER_ROOM = 8;

export type WeaponId =
  | 'chalk_sword'
  | 'ruler_blade'
  | 'chalk_sling'
  | 'giant_eraser'
  | 'chalk_launcher'
  | 'compass'
  | 'protractor'
  | 'eraser_hammer'
  | 'red_wand'
  | 'blue_bow'
  | 'marker_gun'
  | 'notebook';

export type ElementId = 'white' | 'red' | 'blue' | 'green' | 'yellow' | 'purple';

export type DrawingType = 'line' | 'wall' | 'spike' | 'spring' | 'oneway';

export type GameMode = 'ffa' | 'team' | 'domination' | 'last_drawing';

export type MapId = 'classic' | 'floating' | 'geometry' | 'broken';

export type CpuDifficulty = 'easy' | 'normal' | 'hard';

export type HatStyle = 'none' | 'headband' | 'cap' | 'crown' | 'halo' | 'glasses';

export type RandomEventId =
  | 'teacher_patrol'
  | 'chalk_shortage'
  | 'doodle_rampage'
  | 'dust_storm'
  | 'math_time'
  | 'board_flip';

export interface Vec2 {
  x: number;
  y: number;
}

export interface PlayerCustomization {
  name: string;
  chalkColor: string;
  hat: HatStyle;
  weapon: WeaponId;
  elements: [ElementId, ElementId];
}

export interface DrawingEntity {
  id: string;
  ownerId: string;
  team: number;
  type: DrawingType;
  color: string;
  points: Vec2[];
  hp: number;
  maxHp: number;
  createdAt: number;
  expiresAt: number;
  length: number;
}

export interface ProjectileEntity {
  id: string;
  ownerId: string;
  team: number;
  kind:
    | 'chalk_pellet'
    | 'shatter_orb'
    | 'explosive'
    | 'protractor_dart'
    | 'fireball'
    | 'arrow'
    | 'freeze_arrow'
    | 'ink'
    | 'paper_plane'
    | 'spark_bolt'
    | 'wave_slash'
    | 'paper_soldier'
    | 'doodle_shot';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  color: string;
  life: number;
  maxLife: number;
  gravity: number;
  explodeRadius?: number;
  statusOnHit?: 'burn' | 'freeze' | 'ink';
  pierce?: boolean;
  hitIds?: string[];
  angle?: number;
}

export interface HazardEntity {
  id: string;
  ownerId: string;
  team: number;
  kind: 'fire_pillar' | 'barrier_ring' | 'ink_pool' | 'gravity_vortex' | 'teacher_eraser' | 'math_symbol' | 'doodle_npc' | 'shock_wave';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  width?: number;
  height?: number;
  life: number;
  maxLife: number;
  color: string;
  damage?: number;
  label?: string;
  hp?: number;
}

export interface AttackSlashVisual {
  id: string;
  ownerId: string;
  x: number;
  y: number;
  angle: number;
  range: number;
  arc: number;
  color: string;
  kind: 'sword' | 'ruler' | 'eraser' | 'hammer' | 'compass' | 'erase_sweep';
  life: number;
  maxLife: number;
}

export interface HitEffectEvent {
  id: string;
  kind: 'hit' | 'ko' | 'erase' | 'draw' | 'spring' | 'heal' | 'repair' | 'spark' | 'burn' | 'freeze' | 'explosion' | 'damage_num' | 'event';
  x: number;
  y: number;
  color: string;
  text?: string;
  amount?: number;
  angle?: number;
}

export interface KillLogEntry {
  id: string;
  killerName: string;
  killerColor: string;
  victimName: string;
  victimColor: string;
  weaponLabel: string;
  time: number;
}

export interface DominationZone {
  id: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  ownerTeam: number; // -1 neutral, 0 team A, 1 team B
  progress: number; // -100 to 100
}

export interface MapPlatform {
  id: string;
  x: number; // center
  y: number; // center
  w: number;
  h: number;
  oneWay?: boolean;
  shape?: 'rect' | 'tri' | 'circle';
  radius?: number;
  moveAxis?: 'x' | 'y';
  moveAmp?: number;
  moveSpeed?: number;
  movePhase?: number;
  breakable?: boolean;
  broken?: boolean;
  breakWarning?: number;
  baseX?: number;
  baseY?: number;
  angle?: number;
  rotSpeed?: number;
}

export interface PlayerStatus {
  burnTimer: number;
  burnTick: number;
  burnOwnerId: string | null;
  freezeTimer: number;
  inkTimer: number;
  gravityTimer: number;
  nextAttackBurn: boolean;
  statusImmunityTimer: number; // prevents permanent stun/lock
}

export interface PlayerState {
  id: string;
  name: string;
  chalkColor: string;
  hat: HatStyle;
  isCpu: boolean;
  cpuDifficulty?: CpuDifficulty;
  connected: boolean;
  ready: boolean;
  team: number; // 0 or 1 (in FFA each player uses own team index or -1)
  weapon: WeaponId;
  elements: [ElementId, ElementId];
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  aimAngle: number;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  hp: number;
  maxHp: number;
  chalk: number;
  maxChalk: number;
  alive: boolean;
  eliminated: boolean; // used in LAST DRAWING
  respawnTimer: number;
  invincibleTimer: number;
  hurtTimer: number;
  attackTimer: number;
  attackCooldown: number;
  comboStep: number;
  comboResetTimer: number;
  skillCooldown: number;
  skillMaxCooldown: number;
  elementCooldowns: [number, number];
  eraserCooldown: number;
  eraserAnimTimer: number;
  dashTimer: number;
  dashCooldown: number;
  dashDir: 1 | -1;
  walkCycle: number;
  squashX: number;
  squashY: number;
  status: PlayerStatus;
  stats: {
    kos: number;
    deaths: number;
    damageDealt: number;
    drawingsCreated: number;
    drawingsDestroyed: number;
  };
}

export interface ActiveEventState {
  id: RandomEventId;
  label: string;
  description: string;
  timer: number;
  maxTimer: number;
}

export interface SafeZoneState {
  x: number;
  y: number;
  radius: number;
  targetRadius: number;
}

export interface GameSnapshot {
  tick: number;
  mode: GameMode;
  mapId: MapId;
  phase: 'lobby' | 'countdown' | 'playing' | 'ended';
  countdownTimer: number;
  timeRemaining: number;
  elapsedTime: number;
  casualEvents: boolean;
  gravitySign: 1 | -1;
  teamScores: [number, number];
  activeEvent: ActiveEventState | null;
  safeZone: SafeZoneState | null;
  platforms: MapPlatform[];
  players: PlayerState[];
  drawings: DrawingEntity[];
  projectiles: ProjectileEntity[];
  hazards: HazardEntity[];
  slashes: AttackSlashVisual[];
  zones: DominationZone[];
  killLog: KillLogEntry[];
  events: HitEffectEvent[];
  winnerIds: string[];
  winnerTeam: number | null;
  winnerLabel: string;
}

export interface RoomPlayerSummary {
  id: string;
  name: string;
  chalkColor: string;
  hat: HatStyle;
  weapon: WeaponId;
  elements: [ElementId, ElementId];
  team: number;
  ready: boolean;
  isHost: boolean;
  isCpu: boolean;
  connected: boolean;
}

export interface RoomInfo {
  code: string;
  hostId: string;
  mode: GameMode;
  mapId: MapId;
  cpuFill: boolean;
  cpuDifficulty: CpuDifficulty;
  casualEvents: boolean;
  targetPlayers: number;
  phase: 'lobby' | 'countdown' | 'playing' | 'ended';
  spectatorCount: number;
  players: RoomPlayerSummary[];
}

export interface PublicRoomSummary {
  code: string;
  hostName: string;
  mode: GameMode;
  mapId: MapId;
  phase: RoomInfo['phase'];
  playerCount: number;
  maxPlayers: number;
  spectatorCount: number;
}

export interface MatchHistoryItem {
  id: string;
  timestamp: number;
  mode: GameMode;
  mapId: MapId;
  weapon: WeaponId;
  won: boolean;
  kos: number;
  deaths: number;
  damageDealt: number;
  drawingsCreated: number;
  drawingsDestroyed: number;
  isOnline: boolean;
}

export interface CareerRecords {
  matches: number;
  wins: number;
  totalKos: number;
  totalDeaths: number;
  totalDamage: number;
  totalDrawn: number;
  totalDestroyed: number;
  weaponCounts: Partial<Record<WeaponId, number>>;
  history: MatchHistoryItem[];
}

export interface PlayerInputState {
  seq: number;
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpPressed: boolean;
  dashPressed: boolean;
  attack: boolean;
  attackPressed: boolean;
  skillPressed: boolean;
  eraserPressed: boolean;
  element1Pressed: boolean;
  element2Pressed: boolean;
  aimAngle: number;
  aimX: number;
  aimY: number;
}

export interface DrawRequestPayload {
  type: DrawingType;
  points: Vec2[];
}

export interface MatchResultSummary {
  mode: GameMode;
  mapId: MapId;
  winnerLabel: string;
  winnerIds: string[];
  winnerTeam: number | null;
  players: Array<{
    id: string;
    name: string;
    chalkColor: string;
    weapon: WeaponId;
    team: number;
    isCpu: boolean;
    kos: number;
    deaths: number;
    damageDealt: number;
    drawingsCreated: number;
    drawingsDestroyed: number;
  }>;
}

export const CHALK_COLORS = [
  { id: 'white', label: '白チョーク', hex: '#F2F0E6' },
  { id: 'yellow', label: '黄チョーク', hex: '#F7D560' },
  { id: 'pink', label: '赤チョーク', hex: '#F27D7A' },
  { id: 'blue', label: '青チョーク', hex: '#72CCF0' },
  { id: 'green', label: '緑チョーク', hex: '#88DE9D' },
  { id: 'purple', label: '紫チョーク', hex: '#C796EA' },
  { id: 'orange', label: '橙チョーク', hex: '#F6AA68' },
  { id: 'cream', label: 'クリーム', hex: '#F5E6C4' },
];

export const DRAWING_TYPE_INFO: Record<
  DrawingType,
  { label: string; short: string; costMult: number; hp: number; color: string; desc: string }
> = {
  line: {
    label: '自由線',
    short: '足場',
    costMult: 1.0,
    hp: 36,
    color: '#F2F0E6',
    desc: '足場や坂道に使える基本のチョーク線',
  },
  wall: {
    label: '防御壁',
    short: '壁',
    costMult: 1.45,
    hp: 60,
    color: '#A5C9FF',
    desc: '耐久60の厚いチョーク壁。弾や攻撃を防ぐ',
  },
  spike: {
    label: 'トゲ',
    short: 'トゲ',
    costMult: 1.6,
    hp: 32,
    color: '#F27D7A',
    desc: '触れた敵に12ダメージを与える危険な線',
  },
  spring: {
    label: 'バネ',
    short: 'バネ',
    costMult: 1.5,
    hp: 40,
    color: '#F7D560',
    desc: '踏むと高く跳ね上がるジャンプ台',
  },
  oneway: {
    label: '一方通行床',
    short: '床',
    costMult: 0.95,
    hp: 34,
    color: '#88DE9D',
    desc: '下から通り抜けて上に乗れる足場',
  },
};

export const MODE_INFO: Record<GameMode, { label: string; desc: string; targetLabel: string }> = {
  ffa: {
    label: 'FREE FOR ALL',
    desc: '2〜8人の個人戦。5分間で最多KOを目指せ',
    targetLabel: '5分 · 最多KO',
  },
  team: {
    label: 'TEAM BATTLE',
    desc: '最大4対4のチーム戦。先に30KOで勝利',
    targetLabel: '先取30KO',
  },
  domination: {
    label: 'CHALK DOMINATION',
    desc: '3つの陣地を占領。先に300pt獲得で勝利',
    targetLabel: '先取300pt',
  },
  last_drawing: {
    label: 'LAST DRAWING',
    desc: '復活なしのサバイバル。安全地帯が縮小',
    targetLabel: '最後の1人',
  },
};
