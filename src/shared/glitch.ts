import type { WeaponId } from './types.ts';

export const GLITCH_WEAPON_IDS: readonly WeaponId[] = [
  // PHASE 1
  'PATCH_NOTE',
  'OPPOSITE',
  'CAUSALITY',
  'NOTHING',
  'CHANCE',
  // PHASE 2
  'SAVE_FILE',
  'PAUSE',
  'LOADING',
  'POSSIBILITY',
  'CAMERA_SHAKE',
  // PHASE 3
  'BORDER',
  'NULL_CUBE',
  'DIMENSION',
  'INFINITY',
  'MOBIUS',
  // PHASE 4
  'MINIWORLD',
  'DISTORTION',
  'PARALLEL',
  'HEALTH_BAR',
  'INVENTORY',
  // PHASE 5
  'TEXT_BOOK',
  'COMMAND',
  'GAME_MASTER',
  'RULEBOOK',
  'COLOR_GOD',
] as const;

export const GLITCH_WEAPON_SET = new Set<string>(GLITCH_WEAPON_IDS);

export function isGlitchWeapon(id: WeaponId | null | undefined): boolean {
  return Boolean(id && GLITCH_WEAPON_SET.has(id));
}

// ── Whitelists ───────────────────────────────────────────────────────────

export const GAME_MASTER_MODES = [
  'LOW_GRAVITY',
  'BOUNCE',
  'SLIPPERY',
  'HEAVY',
  'REVERSE',
] as const;
export type GameMasterMode = (typeof GAME_MASTER_MODES)[number];

export const GAME_MASTER_LABELS: Record<GameMasterMode, string> = {
  LOW_GRAVITY: '低重力',
  BOUNCE: '高反発',
  SLIPPERY: '滑床',
  HEAVY: '超重量',
  REVERSE: '重力反転',
};

export const PATCH_STATS = [
  'SPEED',
  'MASS',
  'GRAVITY',
  'FRICTION',
  'RESTITUTION',
  'JOINT',
] as const;
export type PatchStat = (typeof PATCH_STATS)[number];

export const PATCH_STAT_LABELS: Record<PatchStat, string> = {
  SPEED: '速度',
  MASS: '重量',
  GRAVITY: '重力',
  FRICTION: '摩擦',
  RESTITUTION: '反発',
  JOINT: '関節',
};

export const TEXT_WORDS = [
  'BAM!',
  'WALL',
  'UP',
  'STOP',
  'BOING',
  'HEAVY',
  'OOPS!',
  'NO!',
] as const;
export type TextWord = (typeof TEXT_WORDS)[number];

export const COMMAND_LIST = [
  'PUSH',
  'PULL',
  'LIFT',
  'HEAVY',
  'LIGHT',
  'BOUNCE',
  'STOP',
  'SWAP',
] as const;
export type CommandId = (typeof COMMAND_LIST)[number];

export const COMMAND_COST: Record<CommandId, number> = {
  PUSH: 25,
  PULL: 25,
  LIFT: 25,
  HEAVY: 20,
  LIGHT: 20,
  BOUNCE: 30,
  STOP: 45,
  SWAP: 50,
};

export const COMMAND_LABELS: Record<CommandId, string> = {
  PUSH: 'PUSH',
  PULL: 'PULL',
  LIFT: 'LIFT',
  HEAVY: 'HEAVY',
  LIGHT: 'LIGHT',
  BOUNCE: 'BOUNCE',
  STOP: 'STOP',
  SWAP: 'SWAP',
};

export const RULE_CONTRACTS = [
  'NO_JUMP',
  'NO_WALK',
  'FRAGILE',
  'HEAVY',
  'EMPTY_HAND',
  'ONE_LIFE',
] as const;
export type RuleContractId = (typeof RULE_CONTRACTS)[number];

export const RULE_CONTRACT_LABELS: Record<RuleContractId, string> = {
  NO_JUMP: '跳躍禁止',
  NO_WALK: '歩行禁止',
  FRAGILE: '軽量脆弱',
  HEAVY: '超重量化',
  EMPTY_HAND: '素手限定',
  ONE_LIFE: '単発危険',
};

export const COLOR_GOD_COLORS = [
  'RED',
  'BLUE',
  'YELLOW',
  'GREEN',
  'PURPLE',
  'ORANGE',
  'WHITE',
  'BLACK',
] as const;
export type ColorGodColor = (typeof COLOR_GOD_COLORS)[number];

export const COLOR_GOD_HEX: Record<ColorGodColor, string> = {
  RED: '#EF4444',
  BLUE: '#3B82F6',
  YELLOW: '#EAB308',
  GREEN: '#22C55E',
  PURPLE: '#A855F7',
  ORANGE: '#F97316',
  WHITE: '#F8FAFC',
  BLACK: '#18181B',
};

export const COLOR_GOD_LABELS: Record<ColorGodColor, string> = {
  RED: '赤/衝',
  BLUE: '青/滑',
  YELLOW: '黄/跳',
  GREEN: '緑/遅',
  PURPLE: '紫/重',
  ORANGE: '橙/粘',
  WHITE: '白/浮',
  BLACK: '黒/吸',
};

export const CHANCE_EVENTS = [
  'HEAVY_SELF',
  'LOW_GRAV',
  'MEGA_BOUNCE',
  'TINY_BURST',
  'SLIPPERY',
  'WIND_GUST',
  'MEGA_PUSH',
  'SELF_OOPS',
] as const;
export type ChanceEventId = (typeof CHANCE_EVENTS)[number];

export const CHANCE_EVENT_LABELS: Record<ChanceEventId, string> = {
  HEAVY_SELF: '激重化!',
  LOW_GRAV: '低重力!',
  MEGA_BOUNCE: '超弾性!',
  TINY_BURST: '小爆風!',
  SLIPPERY: '氷床化!',
  WIND_GUST: '突風!',
  MEGA_PUSH: '大衝撃!',
  SELF_OOPS: 'おっと!',
};

export const PARTIAL_NULL_PARTS = ['ARMS', 'LEGS', 'TORSO'] as const;
export type NullPartMode = (typeof PARTIAL_NULL_PARTS)[number];

export const NULL_PART_LABELS: Record<NullPartMode, string> = {
  ARMS: '両腕',
  LEGS: '両脚',
  TORSO: '胴体',
};

export const HEALTH_BAR_MODES = ['SWORD', 'SHIELD'] as const;
export type HealthBarMode = (typeof HEALTH_BAR_MODES)[number];

export const INVENTORY_MODES = ['STORE', 'TAKE'] as const;

export const GLITCH_OPTION_WHITELIST = new Set<string>([
  ...GAME_MASTER_MODES,
  ...PATCH_STATS,
  ...PATCH_STATS.map((s) => `BUFF:${s}`),
  ...PATCH_STATS.map((s) => `NERF:${s}`),
  ...TEXT_WORDS,
  ...COMMAND_LIST,
  ...RULE_CONTRACTS,
  ...COLOR_GOD_COLORS,
  ...PARTIAL_NULL_PARTS,
  ...HEALTH_BAR_MODES,
  ...INVENTORY_MODES,
  'CHOICE_0',
  'CHOICE_1',
  'CHOICE_2',
]);

export function sanitizeGlitchOption(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined;
  return GLITCH_OPTION_WHITELIST.has(v) ? v : undefined;
}

export function sanitizeGlitchChain(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: string[] = [];
  for (let i = 0; i < Math.min(3, v.length); i += 1) {
    const item = v[i];
    if (typeof item === 'string' && (COMMAND_LIST as readonly string[]).includes(item)) {
      out.push(item);
    }
  }
  return out.length > 0 ? out : undefined;
}

// ── Safety Caps & Balance Constants ──────────────────────────────────────

export const GLITCH_CAPS = {
  SAVE_TTL_SEC: 10.0,
  SAVE_MAX_WORLD_OBJS: 5,
  PAUSE_NORMAL_SEC: 1.0,
  PAUSE_AWAKENED_SEC: 2.0,
  LOADING_SEC: 1.5,
  BORDER_MAX_PER_OWNER: 2,
  BORDER_TTL_SEC: 5.0,
  NULL_PARTIAL_SEC: 1.5,
  NULL_FULL_SEC: 2.0,
  PATCH_TTL_SEC: 5.0,
  DIMENSION_SELF_SEC: 2.0,
  DIMENSION_PRISON_SEC: 3.0,
  INFINITY_TTL_SEC: 5.0,
  INFINITY_MAX_LOOPS: 6,
  INFINITY_MAX_SPEED: 28,
  MOBIUS_TTL_SEC: 5.0,
  MINIWORLD_TTL_SEC: 6.0,
  DISTORTION_TTL_SEC: 5.0,
  PARALLEL_TTL_SEC: 6.0,
  PARALLEL_MAX_PER_OWNER: 1,
  NOTHING_TTL_SEC: 2.5,
  TEXT_TTL_SEC: 4.5,
  TEXT_MAX_WORLD: 6,
  TEXT_MAX_PER_OWNER: 2,
  GAME_MASTER_TTL_SEC: 4.0,
  RULEBOOK_TTL_SEC: 5.0,
  INVENTORY_SLOTS_NORMAL: 4,
  INVENTORY_SLOTS_AWAKENED: 8,
  COMMAND_MAX_ENERGY: 100,
  COMMAND_REGEN_PER_SEC: 8,
  CAUSALITY_TTL_SEC: 5.0,
  CAUSALITY_MAX_NORMAL: 1,
  CAUSALITY_MAX_AWAKENED: 3,
  CAMERA_SHAKE_SEC: 1.4,
  COLOR_GOD_REWRITE_SEC: 4.0,
  COLOR_GOD_WORLD_SEC: 4.5,
  COLOR_GOD_SHATTER_CD_SEC: 12.0,
  CHANCE_EVENT_SEC: 3.2,
} as const;

export interface GlitchOptionSpec {
  value: string;
  label: string;
  cost?: number;
  color?: string;
}

export function getWeaponSelectorOptions(
  weaponId: WeaponId | null | undefined,
  colorLevel: number,
  overcolor: boolean,
): GlitchOptionSpec[] {
  switch (weaponId) {
    case 'GAME_MASTER':
      return GAME_MASTER_MODES.map((m) => ({ value: m, label: GAME_MASTER_LABELS[m] }));
    case 'PATCH_NOTE':
      return [
        ...PATCH_STATS.map((s) => ({ value: `BUFF:${s}`, label: `+${PATCH_STAT_LABELS[s]}` })),
        ...PATCH_STATS.map((s) => ({ value: `NERF:${s}`, label: `-${PATCH_STAT_LABELS[s]}` })),
      ];
    case 'TEXT_BOOK':
      return TEXT_WORDS.map((w) => ({ value: w, label: w }));
    case 'COMMAND':
      return COMMAND_LIST.map((c) => ({ value: c, label: c, cost: COMMAND_COST[c] }));
    case 'RULEBOOK':
      return RULE_CONTRACTS.map((r) => ({ value: r, label: RULE_CONTRACT_LABELS[r] }));
    case 'COLOR_GOD': {
      const avail =
        colorLevel >= 100 || overcolor
          ? COLOR_GOD_COLORS
          : colorLevel >= 75
            ? COLOR_GOD_COLORS.slice(0, 6)
            : colorLevel >= 50
              ? COLOR_GOD_COLORS.slice(0, 4)
              : colorLevel >= 25
                ? COLOR_GOD_COLORS.slice(0, 2)
                : (['WHITE', 'BLACK'] as const);
      return avail.map((c) => ({ value: c, label: COLOR_GOD_LABELS[c], color: COLOR_GOD_HEX[c] }));
    }
    case 'NULL_CUBE':
      return PARTIAL_NULL_PARTS.map((p) => ({ value: p, label: NULL_PART_LABELS[p] }));
    case 'HEALTH_BAR':
      return [
        { value: 'SWORD', label: '剣' },
        { value: 'SHIELD', label: '盾' },
      ];
    case 'INVENTORY':
      return [
        { value: 'STORE', label: '収納' },
        { value: 'TAKE', label: '取出' },
      ];
    default:
      return [];
  }
}

export function getDefaultGlitchOption(weaponId: WeaponId | null | undefined): string | undefined {
  switch (weaponId) {
    case 'GAME_MASTER':
      return 'LOW_GRAVITY';
    case 'PATCH_NOTE':
      return 'BUFF:SPEED';
    case 'TEXT_BOOK':
      return 'BAM!';
    case 'COMMAND':
      return 'PUSH';
    case 'RULEBOOK':
      return 'NO_JUMP';
    case 'COLOR_GOD':
      return 'WHITE';
    case 'NULL_CUBE':
      return 'ARMS';
    case 'HEALTH_BAR':
      return 'SWORD';
    case 'INVENTORY':
      return 'STORE';
    default:
      return undefined;
  }
}

export function isSelectorGlitchWeapon(weaponId: WeaponId | null | undefined): boolean {
  return (
    weaponId === 'GAME_MASTER' ||
    weaponId === 'PATCH_NOTE' ||
    weaponId === 'TEXT_BOOK' ||
    weaponId === 'COMMAND' ||
    weaponId === 'RULEBOOK' ||
    weaponId === 'COLOR_GOD' ||
    weaponId === 'NULL_CUBE' ||
    weaponId === 'HEALTH_BAR' ||
    weaponId === 'INVENTORY'
  );
}
