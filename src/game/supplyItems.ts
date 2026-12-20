import { SupplyItemType } from './types';

export interface SupplyItemMeta {
  type: SupplyItemType;
  label: string;
  japaneseName: string;
  shortDesc: string;
  color: string;
  duration: number; // 0 for instant
}

export const SUPPLY_ITEMS: Record<SupplyItemType, SupplyItemMeta> = {
  medkit: {
    type: 'medkit',
    label: 'MEDKIT',
    japaneseName: '回復キット',
    shortDesc: 'HP+25回復',
    color: '#4ADE80',
    duration: 0,
  },
  fuel_tank: {
    type: 'fuel_tank',
    label: 'FUEL TANK',
    japaneseName: '燃料タンク',
    shortDesc: '推進力1.5倍 (8秒)',
    color: '#FB923C',
    duration: 8,
  },
  gravity_battery: {
    type: 'gravity_battery',
    label: 'GRAVITY BATTERY',
    japaneseName: '重力バッテリー',
    shortDesc: '吸着中ノックバック耐性↑ (8秒)',
    color: '#38BDF8',
    duration: 8,
  },
  coolant: {
    type: 'coolant',
    label: 'COOLANT',
    japaneseName: '冷却材',
    shortDesc: 'スキル残りCD 50%短縮',
    color: '#67E8F9',
    duration: 0,
  },
  space_shield: {
    type: 'space_shield',
    label: 'SPACE SHIELD',
    japaneseName: '宇宙シールド',
    shortDesc: '次ダメージ1回無効',
    color: '#FDE047',
    duration: 18,
  },
  mass_capsule: {
    type: 'mass_capsule',
    label: 'MASS CAPSULE',
    japaneseName: '質量倍増',
    shortDesc: '質量2倍・耐性↑ (8秒)',
    color: '#94A3B8',
    duration: 8,
  },
  light_capsule: {
    type: 'light_capsule',
    label: 'LIGHT CAPSULE',
    japaneseName: '軽量化',
    shortDesc: '質量0.5倍・反動↑ (8秒)',
    color: '#E879F9',
    duration: 8,
  },
  observation_data: {
    type: 'observation_data',
    label: 'OBSERVATION DATA',
    japaneseName: '観測データ',
    shortDesc: '全敵位置HUD表示 (6秒)',
    color: '#A78BFA',
    duration: 6,
  },
};

export const SUPPLY_ITEM_LIST: SupplyItemMeta[] = Object.values(SUPPLY_ITEMS);

export const SUPPLY_CONFIG = {
  spawnInterval: 15,
  chaosSpawnInterval: 6.5,
  maxActiveItems: 5,
  warningDuration: 2.0,
  radius: 18,
  ttl: 34,
} as const;
