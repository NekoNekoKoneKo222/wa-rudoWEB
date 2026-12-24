export enum Team {
  NEUTRAL = 0,
  ORANGE = 1,
  BLUE = 2,
}

export enum InkType {
  NORMAL = 0,
  SLIP = 1,
  BOUNCE = 2,
  GRIP = 3,
  GRAVITY = 4,
  STICKY = 5,
  BOOST = 6,
  EXPLODE = 7,
  // v1.1 New Ink Modules (powering all 8 mixing reactions)
  MAGNET = 8,
  HARDEN = 9,
  FOAM = 10,
  WIND = 11,
  FREEZE = 12,
}

export enum WeaponId {
  PAINT_PISTOL = 0,
  INK_BLADE = 1,
  BOUNCE_HAMMER = 2,
  ROLLER_DASH = 3,
  GRAVITY_BRUSH = 4,
  INK_GRAPPLE = 5,
  PAINT_CANNON = 6,
  SPIN_YOYO = 7,
  // v1.1 New Weapons (total 16)
  INK_CHAINSAW = 8,
  SPRING_GLOVE = 9,
  PAINT_DISC = 10,
  INK_VACUUM = 11,
  INK_PILE_BUNKER = 12,
  FLUID_HOSE = 13,
  PAINT_BOOMERANG = 14,
  GRAVITY_ANCHOR = 15,
}

export enum GameModeId {
  TURF_PHYSICS = 'TURF_PHYSICS',
  COMBO_ARENA = 'COMBO_ARENA',
  RAGDOLL_MAYHEM = 'RAGDOLL_MAYHEM',
  INK_DOMINATION = 'INK_DOMINATION',
}

export enum MapId {
  PAINT_FACTORY = 'PAINT_FACTORY',
  SKY_PLATFORM = 'SKY_PLATFORM',
  SLIPPERY_LAB = 'SLIPPERY_LAB',
  GRAVITY_CHAMBER = 'GRAVITY_CHAMBER',
  RAGDOLL_PARK = 'RAGDOLL_PARK',
  COLOR_RUINS = 'COLOR_RUINS',
  // v1.1 New Physics Gimmick Maps (total 10)
  GEAR_FACTORY = 'GEAR_FACTORY',
  PENDULUM_TOWER = 'PENDULUM_TOWER',
  FLOOD_CHANNEL = 'FLOOD_CHANNEL',
  BROKEN_GRAVITY = 'BROKEN_GRAVITY',
}

export enum PlayerState {
  NORMAL = 0,
  STAGGER = 1,
  RAGDOLL = 2,
  INK_DIVE = 3,
  KO = 4,
}

export enum Difficulty {
  EASY = 'EASY',
  NORMAL = 'NORMAL',
  HARD = 'HARD',
  EXPERT = 'EXPERT',
}

export enum QualityTier {
  ULTRA = 'ULTRA',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
  MINIMUM = 'MINIMUM',
}

export enum SurfaceFace {
  TOP = 0,    // floor
  BOTTOM = 1, // ceiling
  LEFT = 2,   // left-facing wall
  RIGHT = 3,  // right-facing wall
}

export enum AttackKind {
  NONE = 0,
  LIGHT = 1,
  HEAVY = 2,
  UP = 3,
  DOWN = 4,
  AIR = 5,
  SHOOT = 6,
  SPECIAL = 7,
  GRAB = 8,
  THROW = 9,
}

export enum ScreenId {
  TITLE = 'TITLE',
  LOBBY = 'LOBBY',
  WEAPONS = 'WEAPONS',
  GUIDE = 'GUIDE',
  PLAYING = 'PLAYING',
  RESULTS = 'RESULTS',
}

export const WORLD_WIDTH = 1920;
export const WORLD_HEIGHT = 1080;
export const FIXED_DT = 1 / 60;
export const SERVER_TICK_HZ = 60;
export const SNAPSHOT_INTERVAL_MS = 40; // 25 Hz delta broadcast
export const CELL_SIZE = 24;
export const MAX_RAGDOLL_NODES = 10;

// Node indices for articulated 10-part ragdoll
export const RN_HEAD = 0;
export const RN_TORSO = 1;
export const RN_PELVIS = 2;
export const RN_L_ELBOW = 3;
export const RN_L_HAND = 4;
export const RN_R_ELBOW = 5;
export const RN_R_HAND = 6;
export const RN_L_KNEE = 7;
export const RN_L_FOOT = 8;
export const RN_R_KNEE = 9;
// Note: Right foot uses an analytical constraint anchored cleanly during render/sim
// to keep node count compact (10 nodes = 40 bytes raw quantized / 20 bytes delta)

export interface TeamColors {
  main: string;
  bright: string;
  dark: string;
  bgTint: string;
  name: string;
  nameJa: string;
}

export const TEAM_COLORS: Record<Team, TeamColors> = {
  [Team.NEUTRAL]: {
    main: '#64748B',
    bright: '#94A3B8',
    dark: '#334155',
    bgTint: 'rgba(100,116,139,0.2)',
    name: 'NEUTRAL',
    nameJa: '中立',
  },
  [Team.ORANGE]: {
    main: '#FF4D2A',
    bright: '#FF8566',
    dark: '#B82810',
    bgTint: 'rgba(255,77,42,0.18)',
    name: 'SOLAR CORAL',
    nameJa: 'オレンジチーム',
  },
  [Team.BLUE]: {
    main: '#0066FF',
    bright: '#4DA3FF',
    dark: '#003B99',
    bgTint: 'rgba(0,102,255,0.18)',
    name: 'COBALT INK',
    nameJa: 'ブルーチーム',
  },
};

export interface InkTypeConfig {
  id: InkType;
  code: string;
  name: string;
  nameJa: string;
  effect: string;
  friction: number;
  restitution: number;
  wallStick: number;
  gravityScale: number;
  speedMult: number;
  explodePower: number;
  viscosity: number;
  accentSymbol: string;
  badgeColor: string;
}

export const INK_TYPES: Record<InkType, InkTypeConfig> = {
  [InkType.NORMAL]: {
    id: InkType.NORMAL,
    code: 'NRM',
    name: 'Normal',
    nameJa: 'ノーマル',
    effect: '標準的なインク。潜伏で高速回復＆壁登りが可能。',
    friction: 0.85,
    restitution: 0.15,
    wallStick: 0.25,
    gravityScale: 1.0,
    speedMult: 1.08,
    explodePower: 0,
    viscosity: 0.45,
    accentSymbol: '●',
    badgeColor: '#94A3B8',
  },
  [InkType.SLIP]: {
    id: InkType.SLIP,
    code: 'SLP',
    name: 'Slip',
    nameJa: 'スリップ',
    effect: '摩擦が激減し、高速スライディングと急加速が可能。',
    friction: 0.14,
    restitution: 0.22,
    wallStick: 0.05,
    gravityScale: 1.0,
    speedMult: 1.42,
    explodePower: 0,
    viscosity: 0.12,
    accentSymbol: '///',
    badgeColor: '#38BDF8',
  },
  [InkType.BOUNCE]: {
    id: InkType.BOUNCE,
    code: 'BNC',
    name: 'Bounce',
    nameJa: 'バウンド',
    effect: '反発力が大幅上昇。ジャンプ・ラグドール反射が強化。',
    friction: 0.72,
    restitution: 1.28,
    wallStick: 0.15,
    gravityScale: 0.96,
    speedMult: 1.05,
    explodePower: 0,
    viscosity: 0.35,
    accentSymbol: '◎',
    badgeColor: '#A855F7',
  },
  [InkType.GRIP]: {
    id: InkType.GRIP,
    code: 'GRP',
    name: 'Grip',
    nameJa: 'グリップ',
    effect: '壁・天井への吸着力が向上。壁登りや静止が容易。',
    friction: 1.65,
    restitution: 0.05,
    wallStick: 1.0,
    gravityScale: 0.82,
    speedMult: 1.02,
    explodePower: 0,
    viscosity: 0.75,
    accentSymbol: '⋮⋮',
    badgeColor: '#10B981',
  },
  [InkType.GRAVITY]: {
    id: InkType.GRAVITY,
    code: 'GRV',
    name: 'Gravity',
    nameJa: 'グラビティ',
    effect: '上部の局所重力を軽減。空中コンボと浮遊を延長。',
    friction: 0.82,
    restitution: 0.25,
    wallStick: 0.2,
    gravityScale: 0.42,
    speedMult: 1.1,
    explodePower: 0,
    viscosity: 0.3,
    accentSymbol: '▲',
    badgeColor: '#6366F1',
  },
  [InkType.STICKY]: {
    id: InkType.STICKY,
    code: 'STK',
    name: 'Sticky',
    nameJa: 'スティッキー',
    effect: '強粘着インク。敵の移動・ジャンプを強く妨害。',
    friction: 1.9,
    restitution: 0.02,
    wallStick: 0.85,
    gravityScale: 1.18,
    speedMult: 0.56,
    explodePower: 0,
    viscosity: 0.95,
    accentSymbol: '#',
    badgeColor: '#F59E0B',
  },
  [InkType.BOOST]: {
    id: InkType.BOOST,
    code: 'BST',
    name: 'Boost',
    nameJa: 'ブースト',
    effect: '通過すると流動方向へ加速ジェットが発生。',
    friction: 0.32,
    restitution: 0.35,
    wallStick: 0.2,
    gravityScale: 0.92,
    speedMult: 1.55,
    explodePower: 0,
    viscosity: 0.18,
    accentSymbol: '»',
    badgeColor: '#22D3EE',
  },
  [InkType.EXPLODE]: {
    id: InkType.EXPLODE,
    code: 'EXP',
    name: 'Explode',
    nameJa: 'エクスプロード',
    effect: '強攻撃や過量着弾で起爆し、周囲を吹き飛ばす。',
    friction: 0.88,
    restitution: 0.28,
    wallStick: 0.22,
    gravityScale: 1.0,
    speedMult: 1.0,
    explodePower: 1.0,
    viscosity: 0.48,
    accentSymbol: '✳',
    badgeColor: '#F43F5E',
  },
  [InkType.MAGNET]: {
    id: InkType.MAGNET,
    code: 'MAG',
    name: 'Magnet',
    nameJa: '磁力',
    effect: '金属ギミックや重力インクと反応し、強磁場を生む。',
    friction: 0.9,
    restitution: 0.12,
    wallStick: 0.35,
    gravityScale: 0.9,
    speedMult: 1.02,
    explodePower: 0,
    viscosity: 0.55,
    accentSymbol: 'Ω',
    badgeColor: '#A78BFA',
  },
  [InkType.HARDEN]: {
    id: InkType.HARDEN,
    code: 'HRD',
    name: 'Harden',
    nameJa: '硬化',
    effect: '高粘度の結晶インク。爆発と破片化、粘着と拘束を生む。',
    friction: 1.35,
    restitution: 0.45,
    wallStick: 0.65,
    gravityScale: 1.05,
    speedMult: 0.92,
    explodePower: 0,
    viscosity: 0.88,
    accentSymbol: '◆',
    badgeColor: '#CBD5E1',
  },
  [InkType.FOAM]: {
    id: InkType.FOAM,
    code: 'FOM',
    name: 'Foam',
    nameJa: '発泡',
    effect: '軽く広がる泡インク。風圧と混ざると大嵐になり広域塗装。',
    friction: 0.65,
    restitution: 0.55,
    wallStick: 0.3,
    gravityScale: 0.72,
    speedMult: 1.15,
    explodePower: 0,
    viscosity: 0.2,
    accentSymbol: '○',
    badgeColor: '#67E8F9',
  },
  [InkType.WIND]: {
    id: InkType.WIND,
    code: 'WND',
    name: 'Wind',
    nameJa: '風圧',
    effect: '流れ方向に気流を発生。重力・発泡と強烈な複合反応。',
    friction: 0.4,
    restitution: 0.32,
    wallStick: 0.12,
    gravityScale: 0.78,
    speedMult: 1.32,
    explodePower: 0,
    viscosity: 0.15,
    accentSymbol: '≈',
    badgeColor: '#2DD4BF',
  },
  [InkType.FREEZE]: {
    id: InkType.FREEZE,
    code: 'FRZ',
    name: 'Freeze',
    nameJa: '氷結',
    effect: '冷却硬化インク。スリップと混ざると超低摩擦の氷床を形成。',
    friction: 0.08,
    restitution: 0.38,
    wallStick: 0.04,
    gravityScale: 1.0,
    speedMult: 1.36,
    explodePower: 0,
    viscosity: 0.22,
    accentSymbol: '❄',
    badgeColor: '#BAE6FD',
  },
};

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  nameJa: string;
  role: string;
  atk: number;     // 1-10
  paint: number;   // 1-10
  mob: number;     // 1-10
  combo: number;   // 1-10
  shootDamage: number;
  shootInkCost: number;
  shootCooldown: number;
  shootSpeed: number;
  shootSpread: number;
  shootCount: number;
  shootRecoil: number;
  shootRadius: number;
  lightDamage: number;
  lightKnockback: number;
  lightRange: number;
  lightCooldown: number;
  heavyDamage: number;
  heavyKnockback: number;
  heavyRange: number;
  heavyCooldown: number;
  heavyInkCost: number;
  specialName: string;
  specialDamage: number;
  specialKnockback: number;
  specialCooldown: number;
  specialInkCost: number;
  ragdollThreshold: number;
  description: string;
}

export const WEAPONS: WeaponConfig[] = [
  {
    id: WeaponId.PAINT_PISTOL,
    name: 'Paint Pistol',
    nameJa: 'ペイントピストル',
    role: '万能バランス',
    atk: 6, paint: 7, mob: 8, combo: 8,
    shootDamage: 9, shootInkCost: 5, shootCooldown: 0.16, shootSpeed: 980, shootSpread: 0.05, shootCount: 1, shootRecoil: 145, shootRadius: 9,
    lightDamage: 10, lightKnockback: 310, lightRange: 64, lightCooldown: 0.24,
    heavyDamage: 20, heavyKnockback: 760, heavyRange: 80, heavyCooldown: 0.62, heavyInkCost: 14,
    specialName: 'バーストスプラッシュ', specialDamage: 12, specialKnockback: 460, specialCooldown: 2.2, specialInkCost: 22,
    ragdollThreshold: 640,
    description: '高連射のインク弾と下射撃反動ジャンプが優秀。あらゆるコンボの起点。',
  },
  {
    id: WeaponId.INK_BLADE,
    name: 'Ink Blade',
    nameJa: 'インクブレード',
    role: '近接コンボ',
    atk: 8, paint: 5, mob: 9, combo: 10,
    shootDamage: 11, shootInkCost: 8, shootCooldown: 0.32, shootSpeed: 880, shootSpread: 0.02, shootCount: 1, shootRecoil: 90, shootRadius: 11,
    lightDamage: 13, lightKnockback: 320, lightRange: 92, lightCooldown: 0.18,
    heavyDamage: 24, heavyKnockback: 860, heavyRange: 108, heavyCooldown: 0.56, heavyInkCost: 12,
    specialName: '閃光インク斬り', specialDamage: 19, specialKnockback: 690, specialCooldown: 2.5, specialInkCost: 20,
    ragdollThreshold: 610,
    description: '高速三段斬りと空中追撃に特化。特殊技で敵をすり抜けて打ち上げる。',
  },
  {
    id: WeaponId.BOUNCE_HAMMER,
    name: 'Bounce Hammer',
    nameJa: 'バウンドハンマー',
    role: 'ラグドール吹飛ばし',
    atk: 10, paint: 6, mob: 5, combo: 7,
    shootDamage: 14, shootInkCost: 14, shootCooldown: 0.48, shootSpeed: 700, shootSpread: 0.08, shootCount: 1, shootRecoil: 240, shootRadius: 15,
    lightDamage: 18, lightKnockback: 540, lightRange: 96, lightCooldown: 0.36,
    heavyDamage: 32, heavyKnockback: 1160, heavyRange: 118, heavyCooldown: 0.85, heavyInkCost: 20,
    specialName: 'ピンボールスマッシュ', specialDamage: 28, specialKnockback: 1280, specialCooldown: 3.1, specialInkCost: 28,
    ragdollThreshold: 490,
    description: '一撃で敵をラグドール化して壁や床へ激突させる超重量ハンマー。',
  },
  {
    id: WeaponId.ROLLER_DASH,
    name: 'Roller Dash',
    nameJa: 'ローラーダッシュ',
    role: '塗り面積制圧',
    atk: 7, paint: 10, mob: 8, combo: 6,
    shootDamage: 8, shootInkCost: 9, shootCooldown: 0.36, shootSpeed: 680, shootSpread: 0.38, shootCount: 5, shootRecoil: 170, shootRadius: 9,
    lightDamage: 14, lightKnockback: 460, lightRange: 84, lightCooldown: 0.28,
    heavyDamage: 23, heavyKnockback: 820, heavyRange: 96, heavyCooldown: 0.68, heavyInkCost: 18,
    specialName: '突撃ローラーウェイブ', specialDamage: 21, specialKnockback: 790, specialCooldown: 2.6, specialInkCost: 24,
    ragdollThreshold: 600,
    description: '扇状スプラッシュと高速突進で地形を一瞬で塗り替える陣取り特化武器。',
  },
  {
    id: WeaponId.GRAVITY_BRUSH,
    name: 'Gravity Brush',
    nameJa: 'グラビティブラシ',
    role: '浮遊＆空間制御',
    atk: 6, paint: 9, mob: 7, combo: 9,
    shootDamage: 10, shootInkCost: 8, shootCooldown: 0.26, shootSpeed: 760, shootSpread: 0.14, shootCount: 2, shootRecoil: 165, shootRadius: 11,
    lightDamage: 11, lightKnockback: 360, lightRange: 98, lightCooldown: 0.25,
    heavyDamage: 20, heavyKnockback: 740, heavyRange: 112, heavyCooldown: 0.65, heavyInkCost: 16,
    specialName: '反重力ウェーブ', specialDamage: 15, specialKnockback: 710, specialCooldown: 2.8, specialInkCost: 25,
    ragdollThreshold: 590,
    description: '敵を浮かせながら広い範囲を塗装。エアジャグルコンボへの接続が極めて容易。',
  },
  {
    id: WeaponId.INK_GRAPPLE,
    name: 'Ink Grapple',
    nameJa: 'インクグラップル',
    role: '高速引き寄せ',
    atk: 7, paint: 6, mob: 10, combo: 9,
    shootDamage: 11, shootInkCost: 7, shootCooldown: 0.24, shootSpeed: 1060, shootSpread: 0.03, shootCount: 1, shootRecoil: 110, shootRadius: 8,
    lightDamage: 12, lightKnockback: 330, lightRange: 86, lightCooldown: 0.23,
    heavyDamage: 22, heavyKnockback: 820, heavyRange: 100, heavyCooldown: 0.60, heavyInkCost: 14,
    specialName: 'ワイヤーキャッチ', specialDamage: 14, specialKnockback: 600, specialCooldown: 2.4, specialInkCost: 18,
    ragdollThreshold: 600,
    description: '地形や敵をインクワイヤーで引き寄せる高機動フック。落下からの復帰も最強。',
  },
  {
    id: WeaponId.PAINT_CANNON,
    name: 'Paint Cannon',
    nameJa: 'ペイントキャノン',
    role: '超反動・爆発',
    atk: 9, paint: 9, mob: 6, combo: 7,
    shootDamage: 22, shootInkCost: 18, shootCooldown: 0.56, shootSpeed: 740, shootSpread: 0.04, shootCount: 1, shootRecoil: 410, shootRadius: 18,
    lightDamage: 15, lightKnockback: 490, lightRange: 82, lightCooldown: 0.34,
    heavyDamage: 29, heavyKnockback: 1050, heavyRange: 104, heavyCooldown: 0.82, heavyInkCost: 22,
    specialName: 'ロケットスプラッシュ', specialDamage: 26, specialKnockback: 1120, specialCooldown: 3.3, specialInkCost: 30,
    ragdollThreshold: 530,
    description: '巨大な爆裂インク弾と圧倒的反動ジャンプで空を舞う砲撃スタイル。',
  },
  {
    id: WeaponId.SPIN_YOYO,
    name: 'Spin Yo-Yo',
    nameJa: 'スピンヨーヨー',
    role: '中距離多段',
    atk: 8, paint: 8, mob: 7, combo: 10,
    shootDamage: 10, shootInkCost: 7, shootCooldown: 0.20, shootSpeed: 900, shootSpread: 0.06, shootCount: 2, shootRecoil: 110, shootRadius: 10,
    lightDamage: 11, lightKnockback: 280, lightRange: 112, lightCooldown: 0.22,
    heavyDamage: 22, heavyKnockback: 810, heavyRange: 132, heavyCooldown: 0.62, heavyInkCost: 16,
    specialName: 'トルネードスピン', specialDamage: 18, specialKnockback: 680, specialCooldown: 2.7, specialInkCost: 22,
    ragdollThreshold: 620,
    description: '長いリーチの回転多段ヒットでコンボ数を稼ぎながら広範囲にインクを撒く。',
  },
  // === v1.1 New Weapons ===
  {
    id: WeaponId.INK_CHAINSAW,
    name: 'Ink Chainsaw',
    nameJa: 'インクチェーンソー',
    role: '超近接連撃',
    atk: 9, paint: 7, mob: 7, combo: 10,
    shootDamage: 7, shootInkCost: 5, shootCooldown: 0.12, shootSpeed: 640, shootSpread: 0.25, shootCount: 2, shootRecoil: 40, shootRadius: 8,
    lightDamage: 9, lightKnockback: 190, lightRange: 78, lightCooldown: 0.11,
    heavyDamage: 26, heavyKnockback: 760, heavyRange: 96, heavyCooldown: 0.58, heavyInkCost: 16,
    specialName: 'チェーンラッシュ', specialDamage: 22, specialKnockback: 690, specialCooldown: 2.5, specialInkCost: 22,
    ragdollThreshold: 590,
    description: '超高速の連続切断と周囲へのインク飛散で近距離コンボを刻み込む。',
  },
  {
    id: WeaponId.SPRING_GLOVE,
    name: 'Spring Glove',
    nameJa: 'スプリンググローブ',
    role: '伸縮強ノックバック',
    atk: 9, paint: 6, mob: 7, combo: 8,
    shootDamage: 12, shootInkCost: 9, shootCooldown: 0.34, shootSpeed: 980, shootSpread: 0.04, shootCount: 1, shootRecoil: 180, shootRadius: 12,
    lightDamage: 15, lightKnockback: 620, lightRange: 126, lightCooldown: 0.28,
    heavyDamage: 30, heavyKnockback: 1240, heavyRange: 148, heavyCooldown: 0.78, heavyInkCost: 18,
    specialName: 'スプリングバースト', specialDamage: 26, specialKnockback: 1320, specialCooldown: 2.9, specialInkCost: 24,
    ragdollThreshold: 500,
    description: 'バネ式パンチで中距離から一気にラグドール化＆壁反射へ叩き込む。',
  },
  {
    id: WeaponId.PAINT_DISC,
    name: 'Paint Disc',
    nameJa: 'ペイントディスク',
    role: '壁反射コンボ',
    atk: 7, paint: 9, mob: 8, combo: 9,
    shootDamage: 11, shootInkCost: 9, shootCooldown: 0.32, shootSpeed: 960, shootSpread: 0.02, shootCount: 1, shootRecoil: 70, shootRadius: 13,
    lightDamage: 12, lightKnockback: 310, lightRange: 82, lightCooldown: 0.24,
    heavyDamage: 21, heavyKnockback: 790, heavyRange: 96, heavyCooldown: 0.62, heavyInkCost: 16,
    specialName: 'マルチディスク', specialDamage: 13, specialKnockback: 460, specialCooldown: 2.6, specialInkCost: 24,
    ragdollThreshold: 600,
    description: '壁や床で最大5回反射し軌道上を塗り続けるピンボール円盤武器。',
  },
  {
    id: WeaponId.INK_VACUUM,
    name: 'Ink Vacuum',
    nameJa: 'インクバキューム',
    role: '吸引＆再利用',
    atk: 6, paint: 8, mob: 7, combo: 7,
    shootDamage: 14, shootInkCost: 6, shootCooldown: 0.28, shootSpeed: 1020, shootSpread: 0.06, shootCount: 1, shootRecoil: 220, shootRadius: 15,
    lightDamage: 10, lightKnockback: -320, lightRange: 135, lightCooldown: 0.22,
    heavyDamage: 25, heavyKnockback: 920, heavyRange: 110, heavyCooldown: 0.68, heavyInkCost: 14,
    specialName: '吸引フィールド', specialDamage: 14, specialKnockback: 520, specialCooldown: 3.0, specialInkCost: 20,
    ragdollThreshold: 590,
    description: '敵インクを吸い取って自タンクへ還元し、圧縮弾として叩き返す。',
  },
  {
    id: WeaponId.INK_PILE_BUNKER,
    name: 'Ink Pile Bunker',
    nameJa: 'パイルバンカー',
    role: '瞬間超火力',
    atk: 10, paint: 5, mob: 6, combo: 7,
    shootDamage: 16, shootInkCost: 15, shootCooldown: 0.54, shootSpeed: 1180, shootSpread: 0.01, shootCount: 1, shootRecoil: 340, shootRadius: 12,
    lightDamage: 20, lightKnockback: 680, lightRange: 76, lightCooldown: 0.42,
    heavyDamage: 38, heavyKnockback: 1340, heavyRange: 94, heavyCooldown: 0.96, heavyInkCost: 22,
    specialName: '地面穿孔インパクト', specialDamage: 32, specialKnockback: 1260, specialCooldown: 3.4, specialInkCost: 28,
    ragdollThreshold: 450,
    description: '一撃の破壊力と衝撃力は全武器最強。距離を詰めて貫通衝撃を撃ち込む。',
  },
  {
    id: WeaponId.FLUID_HOSE,
    name: 'Fluid Hose',
    nameJa: 'フルイドホース',
    role: '流体＆サーフィン起点',
    atk: 6, paint: 10, mob: 8, combo: 8,
    shootDamage: 6, shootInkCost: 4, shootCooldown: 0.08, shootSpeed: 840, shootSpread: 0.12, shootCount: 1, shootRecoil: 85, shootRadius: 10,
    lightDamage: 10, lightKnockback: 380, lightRange: 104, lightCooldown: 0.24,
    heavyDamage: 19, heavyKnockback: 820, heavyRange: 116, heavyCooldown: 0.64, heavyInkCost: 16,
    specialName: 'インクウェーブ', specialDamage: 16, specialKnockback: 760, specialCooldown: 2.4, specialInkCost: 22,
    ragdollThreshold: 620,
    description: '大量の流動インクを連続噴射し、高速サーフィン経路と波を一瞬で作る。',
  },
  {
    id: WeaponId.PAINT_BOOMERANG,
    name: 'Paint Boomerang',
    nameJa: 'ペイントブーメラン',
    role: '往復マルチヒット',
    atk: 8, paint: 9, mob: 8, combo: 9,
    shootDamage: 12, shootInkCost: 10, shootCooldown: 0.36, shootSpeed: 890, shootSpread: 0.02, shootCount: 1, shootRecoil: 65, shootRadius: 14,
    lightDamage: 12, lightKnockback: 340, lightRange: 96, lightCooldown: 0.24,
    heavyDamage: 24, heavyKnockback: 840, heavyRange: 112, heavyCooldown: 0.66, heavyInkCost: 16,
    specialName: 'ツインリターン', specialDamage: 16, specialKnockback: 600, specialCooldown: 2.7, specialInkCost: 24,
    ragdollThreshold: 590,
    description: '投げた後に自分の元へ戻る軌道で背後からの追撃と広域塗装を同時実現。',
  },
  {
    id: WeaponId.GRAVITY_ANCHOR,
    name: 'Gravity Anchor',
    nameJa: 'グラビティアンカー',
    role: '重力固定＆制圧',
    atk: 8, paint: 7, mob: 6, combo: 10,
    shootDamage: 13, shootInkCost: 11, shootCooldown: 0.42, shootSpeed: 760, shootSpread: 0.04, shootCount: 1, shootRecoil: 140, shootRadius: 14,
    lightDamage: 14, lightKnockback: 460, lightRange: 102, lightCooldown: 0.30,
    heavyDamage: 24, heavyKnockback: 920, heavyRange: 118, heavyCooldown: 0.72, heavyInkCost: 18,
    specialName: '重力固定フィールド', specialDamage: 16, specialKnockback: 540, specialCooldown: 3.1, specialInkCost: 26,
    ragdollThreshold: 560,
    description: '着弾地点に引力アンカーを展開し、敵を引きずり込んでコンボへ繋げる。',
  },
];

export interface GameModeConfig {
  id: GameModeId;
  name: string;
  nameJa: string;
  durationSec: number;
  knockbackMult: number;
  description: string;
}

export const GAME_MODES: GameModeConfig[] = [
  {
    id: GameModeId.TURF_PHYSICS,
    name: 'TURF PHYSICS',
    nameJa: 'ターフフィジックス',
    durationSec: 180,
    knockbackMult: 1.0,
    description: '3分間で床・壁・天井の塗り面積占有率を競う標準ルール。',
  },
  {
    id: GameModeId.COMBO_ARENA,
    name: 'COMBO ARENA',
    nameJa: 'コンボアリーナ',
    durationSec: 150,
    knockbackMult: 1.08,
    description: 'KO数とコンボ連携スコアの合計で勝敗を決めるテクニカル対戦。',
  },
  {
    id: GameModeId.RAGDOLL_MAYHEM,
    name: 'RAGDOLL MAYHEM',
    nameJa: 'ラグドールメイヘム',
    durationSec: 150,
    knockbackMult: 1.72,
    description: 'ノックバックと壁反射ダメージが大幅強化された超物理乱闘。',
  },
  {
    id: GameModeId.INK_DOMINATION,
    name: 'INK DOMINATION',
    nameJa: 'インクドミネーション',
    durationSec: 180,
    knockbackMult: 1.05,
    description: '中央制圧ゾーンを自チーム色で塗り維持し、ポイント先取を目指す。',
  },
];

export interface QualityPreset {
  tier: QualityTier;
  maxParticles: number;
  effectsMult: number;
  dprCap: number;
  bgDetail: boolean;
  interpSmooth: boolean;
  shakeMult: number;
}

export const QUALITY_PRESETS: Record<QualityTier, QualityPreset> = {
  [QualityTier.ULTRA]: { tier: QualityTier.ULTRA, maxParticles: 420, effectsMult: 1.0, dprCap: 2.0, bgDetail: true, interpSmooth: true, shakeMult: 1.0 },
  [QualityTier.HIGH]: { tier: QualityTier.HIGH, maxParticles: 280, effectsMult: 0.85, dprCap: 1.5, bgDetail: true, interpSmooth: true, shakeMult: 0.85 },
  [QualityTier.MEDIUM]: { tier: QualityTier.MEDIUM, maxParticles: 160, effectsMult: 0.65, dprCap: 1.25, bgDetail: true, interpSmooth: true, shakeMult: 0.65 },
  [QualityTier.LOW]: { tier: QualityTier.LOW, maxParticles: 80, effectsMult: 0.4, dprCap: 1.0, bgDetail: false, interpSmooth: false, shakeMult: 0.35 },
  [QualityTier.MINIMUM]: { tier: QualityTier.MINIMUM, maxParticles: 36, effectsMult: 0.2, dprCap: 0.85, bgDetail: false, interpSmooth: false, shakeMult: 0.0 },
};

export interface KeyBindings {
  left: string;
  right: string;
  jump: string;
  down: string;
  dash: string;
  heavy: string;
  special: string;
  tech: string;
  dive: string;
  rope: string;
  grab: string;
  surf: string;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'KeyW',
  down: 'KeyS',
  dash: 'ShiftLeft',
  heavy: 'KeyE',
  special: 'KeyQ',
  tech: 'KeyR',
  dive: 'KeyF',
  rope: 'KeyG',
  grab: 'KeyT',
  surf: 'KeyC',
};

export interface TouchControlConfig {
  enabled: 'AUTO' | 'ON' | 'OFF';
  scale: number;     // 0.7 - 1.4
  opacity: number;   // 0.25 - 1.0
  offsetY: number;   // -60 to 60
  spreadX: number;   // -40 to 60
}

export interface SettingsState {
  quality: QualityTier;
  volume: number;
  muted: boolean;
  keyBindings: KeyBindings;
  touch: TouchControlConfig;
  showDebug: boolean;
}

export const DEFAULT_SETTINGS: SettingsState = {
  quality: QualityTier.HIGH,
  volume: 0.65,
  muted: false,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
  touch: {
    enabled: 'AUTO',
    scale: 1.0,
    opacity: 0.75,
    offsetY: 0,
    spreadX: 0,
  },
  showDebug: false,
};

// Map geometry types
export interface PlatformDef {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  paintable: boolean;
  moving?: { axis: 'x' | 'y'; amp: number; speed: number; phase: number };
  crumble?: boolean;
  oneWay?: boolean;
  frictionMult?: number;
  restitution?: number;
  label?: string;
}

export interface GimmickZone {
  id: string;
  kind:
    | 'GRAVITY_LOW'
    | 'GRAVITY_REVERSE'
    | 'CONVEYOR'
    | 'JUMP_PAD'
    | 'BUMPER'
    | 'DOMINATION'
    // v1.1 8 Physics Gimmicks
    | 'GEAR'
    | 'PENDULUM_HAMMER'
    | 'BREAK_BRIDGE'
    | 'WATERWHEEL'
    | 'FAN'
    | 'TILT_PLATFORM'
    | 'SPRING_FLOOR'
    | 'GRAVITY_GENERATOR';
  x: number;
  y: number;
  w: number;
  h: number;
  vx?: number;
  vy?: number;
  radius?: number;
  speed?: number;
  length?: number;
  amp?: number;
  power?: number;
  phase?: number;
}

export interface GimmickRuntimeState {
  id: string;
  angle: number;
  angVel: number;
  broken: boolean;
  hp: number;
  respawnTimer: number;
  compression: number;
}

export interface ActiveField {
  id: number;
  kind: string; // InkReactionId or 'GRAVITY_LOCK' | 'VACUUM'
  ownerId: string;
  team: Team;
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface MapConfig {
  id: MapId;
  name: string;
  nameJa: string;
  theme: string;
  bgTop: string;
  bgBottom: string;
  gridColor: string;
  platformFill: string;
  platformEdge: string;
  accent: string;
  gravityScale: number;
  defaultFriction: number;
  spawns: { orange: Array<{ x: number; y: number }>; blue: Array<{ x: number; y: number }> };
  platforms: PlatformDef[];
  gimmicks: GimmickZone[];
}

export interface PaintCell {
  id: number;
  platIndex: number;
  face: SurfaceFace;
  x: number;
  y: number;
  w: number;
  h: number;
  owner: Team;
  amount: number;      // 0..1
  inkType: InkType;
  wetness: number;     // 0..1
  flowDir: number;     // -1..1
  updatedAt: number;
}

export interface InputPacket {
  seq: number;
  timestamp: number;
  moveX: number;       // -1..1
  moveY: number;       // -1..1 (down = +1)
  aimAngle: number;    // radians
  buttons: number;     // bitmask
}

export const BTN_JUMP = 1 << 0;
export const BTN_SHOOT = 1 << 1;
export const BTN_LIGHT = 1 << 2;
export const BTN_HEAVY = 1 << 3;
export const BTN_SPECIAL = 1 << 4;
export const BTN_DASH = 1 << 5;
export const BTN_TECH = 1 << 6;
export const BTN_DIVE = 1 << 7;
export const BTN_GRAB = 1 << 8;
export const BTN_DOWN = 1 << 9;
// v1.1 New Context Input Bits
export const BTN_ROPE = 1 << 10;
export const BTN_SURF = 1 << 11;
export const BTN_REEL_IN = 1 << 12;
export const BTN_REEL_OUT = 1 << 13;
export const BTN_THROW = 1 << 14;
export const BTN_SLAM = 1 << 15;

export interface RagdollNode {
  x: number;
  y: number;
  px: number;
  py: number;
  radius: number;
}

export interface PlayerSim {
  id: string;
  slot: number;
  name: string;
  team: Team;
  isBot: boolean;
  difficulty: Difficulty;
  weapon: WeaponId;
  inkType: InkType;
  ready: boolean;
  connected: boolean;

  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: number; // 1 or -1
  aimAngle: number;
  grounded: boolean;
  wallContact: number; // -1 left, 1 right, 0 none
  ceilingContact: boolean;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  sliding: boolean;
  dashingTimer: number;
  dashCooldown: number;
  inkDive: boolean;
  wallClimbing: boolean;
  onInkType: InkType;
  onInkOwner: Team;

  state: PlayerState;
  stateTimer: number;
  ragdollRecoveryBlend: number;
  ragdollNodes: RagdollNode[];
  ragdollAngle: number;
  ragdollAngVel: number;
  techCooldown: number;
  hitFlash: number;
  invulnTimer: number;

  hp: number;
  maxHp: number;
  ink: number;
  maxInk: number;
  shootCooldown: number;
  meleeCooldown: number;
  heavyCooldown: number;
  specialCooldown: number;
  attackKind: AttackKind;
  attackTimer: number;
  attackComboStep: number;
  attackComboReset: number;
  grappleActive: boolean;
  grappleX: number;
  grappleY: number;
  grappleTargetId: string | null;
  grabTargetId: string | null;

  // Combo stats (as attacker)
  comboCount: number;
  comboDamage: number;
  comboInkGain: number;
  comboTimer: number;
  comboName: string;
  comboMult: number;
  comboTags: number; // bitmask of hit kinds for naming
  lastHitTime: number;

  // Victim combo tracking (for infinite prevention, anti-bully protection & gravity scaling)
  takenComboCount: number;
  takenComboTimer: number;
  takenComboDamage: number;
  takenStunTime: number;
  bulletImmunityTimer: number;

  // Match stats
  kos: number;
  deaths: number;
  damageDealt: number;
  maxCombo: number;
  comboScore: number;
  paintCount: number;
  respawnTimer: number;

  // Server reconciliation tracking
  lastProcessedSeq: number;
  inputBuffer: number; // buffered button press
  inputBufferTimer: number;

  // v1.1 Ink Rope & Pendulum
  ropeActive: boolean;
  ropeAnchorX: number;
  ropeAnchorY: number;
  ropeAnchorPlatIdx: number;
  ropeAnchorTargetId: string | null;
  ropeLen: number;
  ropeCooldown: number;
  ropeTaut: boolean;

  // v1.1 Ink Surfing
  surfing: boolean;
  surfWaveImpulse: number;

  // v1.1 Ragdoll Grab & Throw
  grabCooldown: number;
  grabHoldTimer: number;
  regrabImmunityTimer: number;
  grabbedById: string | null;
  thrownByAttackerId: string | null;
  thrownTimer: number;

  // v1.1 Special Physics Combo tracking
  wallBounceComboCount: number;
  inkTypesHitMask: number;
  reactionChainCount: number;
  lastReactionTime: number;
  peakFallVy: number;
  inGravityZone: boolean;
  specialComboLabel: string;
  specialComboTimer: number;
}

export interface ProjectileSim {
  id: number;
  ownerId: string;
  team: Team;
  inkType: InkType;
  weapon: WeaponId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockback: number;
  life: number;
  maxLife: number;
  gravityScale: number;
  isSpecial: boolean;
  bouncesLeft?: number;
  returning?: boolean;
  isAnchor?: boolean;
}

export interface InkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  team: Team;
  inkType: InkType;
  inkAmount: number;
  life: number;
  maxLife: number;
  gravityScale: number;
  drip: boolean;
  visualOnly: boolean;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  vy: number;
  text: string;
  subText?: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export interface SimEvent {
  type:
    | 'HIT' | 'SPLASH' | 'EXPLODE' | 'KO' | 'COMBO'
    | 'RAGDOLL_START' | 'RAGDOLL_END' | 'TECH' | 'SHOOT' | 'MELEE'
    | 'BOUNCE' | 'DOM_TICK' | 'COUNTDOWN' | 'MATCH_END'
    | 'MIX_REACTION' | 'SPECIAL_COMBO' | 'ROPE_ATTACH' | 'ROPE_DETACH' | 'GIMMICK_BREAK';
  id?: number;
  x: number;
  y: number;
  team?: Team;
  inkType?: InkType;
  amount?: number;
  power?: number;
  text?: string;
  playerId?: string;
  targetId?: string;
  weapon?: WeaponId;
  color?: string;
}

export interface RoomConfig {
  mode: GameModeId;
  map: MapId;
  botDifficulty: Difficulty;
  botCount: number;
}

export interface LobbyMember {
  id: string;
  slot: number;
  name: string;
  team: Team;
  weapon: WeaponId;
  inkType: InkType;
  isBot: boolean;
  difficulty: Difficulty;
  ready: boolean;
  connected: boolean;
  ping: number;
}

export interface MatchSummary {
  winner: Team;
  mode: GameModeId;
  map: MapId;
  orangeTurf: number;
  blueTurf: number;
  orangeScore: number;
  blueScore: number;
  orangeKos: number;
  blueKos: number;
  mvpId: string;
  mvpName: string;
  players: Array<{
    id: string;
    name: string;
    team: Team;
    weapon: WeaponId;
    inkType: InkType;
    isBot: boolean;
    kos: number;
    deaths: number;
    maxCombo: number;
    damageDealt: number;
    paintCount: number;
    comboScore: number;
  }>;
}

export interface HudSnapshot {
  screen: ScreenId;
  mode: GameModeId;
  map: MapId;
  isOnline: boolean;
  roomCode: string;
  connectionStatus: 'OFFLINE' | 'CONNECTING' | 'CONNECTED' | 'RECONNECTING' | 'DISCONNECTED';
  timeLeft: number;
  countdown: number;
  orangeTurf: number;
  blueTurf: number;
  orangeDomPoints: number;
  blueDomPoints: number;
  domOwner: Team;
  domProgress: number;
  orangeKos: number;
  blueKos: number;
  localPlayer: {
    id: string;
    name: string;
    team: Team;
    hp: number;
    maxHp: number;
    ink: number;
    maxInk: number;
    state: PlayerState;
    weapon: WeaponId;
    inkType: InkType;
    onInkType: InkType;
    onInkOwner: Team;
    shootCdRatio: number;
    heavyCdRatio: number;
    specialCdRatio: number;
    dashCdRatio: number;
    comboCount: number;
    comboDamage: number;
    comboInkGain: number;
    comboMult: number;
    comboName: string;
    comboTimer: number;
    kos: number;
    respawnTimer: number;
    invulnTimer: number;
    // v1.1 Live Context HUD flags
    ropeActive: boolean;
    ropeLenMeters: number;
    surfing: boolean;
    grabbingEnemy: boolean;
    grabbedByEnemy: boolean;
    grabCdRatio: number;
    specialComboLabel: string;
    specialComboTimer: number;
  } | null;
  fps: number;
  ping: number;
  rtt: number;
  jitter: number;
  packetLossPct: number;
  bandwidthKbps: number;
  physicsMs: number;
  ragdollBodyCount: number;
  particleCount: number;
  paintedCellCount: number;
  totalCellCount: number;
  serverDelayMs: number;
  reconcileCount: number;
  qualityActive: QualityTier;
  lobbyMembers: LobbyMember[];
  localId: string;
  isHost: boolean;
  summary: MatchSummary | null;
  netSim: NetSimConfig;
}

export interface NetSimConfig {
  enabled: boolean;
  latencyMs: number;
  jitterMs: number;
  packetDropPct: number;
  frozen: boolean;
}

export const DEFAULT_NET_SIM: NetSimConfig = {
  enabled: false,
  latencyMs: 0,
  jitterMs: 0,
  packetDropPct: 0,
  frozen: false,
};
