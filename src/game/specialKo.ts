import { SpecialKoType } from './types';

export interface SpecialKoMeta {
  id: SpecialKoType;
  label: string;
  japaneseTitle: string;
  color: string;
  masteryXpBonus: number;
  achievementTitle: string;
}

export const SPECIAL_KO_META: Record<SpecialKoType, SpecialKoMeta> = {
  METEOR_KO: {
    id: 'METEOR_KO',
    label: 'METEOR KO',
    japaneseTitle: '隕石撃破',
    color: '#FACC15',
    masteryXpBonus: 35,
    achievementTitle: 'メテオストライカー',
  },
  CHAIN_REACTION: {
    id: 'CHAIN_REACTION',
    label: 'CHAIN REACTION',
    japaneseTitle: '連鎖反応',
    color: '#FB923C',
    masteryXpBonus: 55,
    achievementTitle: 'チェインマスター',
  },
  ORBITAL_STRIKE: {
    id: 'ORBITAL_STRIKE',
    label: 'ORBITAL STRIKE',
    japaneseTitle: '軌道強襲',
    color: '#38BDF8',
    masteryXpBonus: 50,
    achievementTitle: 'オービタルエース',
  },
  PLANET_BREAKER: {
    id: 'PLANET_BREAKER',
    label: 'PLANET BREAKER',
    japaneseTitle: '惑星破壊',
    color: '#F43F5E',
    masteryXpBonus: 65,
    achievementTitle: 'プラネットブレイカー',
  },
  LONG_SHOT: {
    id: 'LONG_SHOT',
    label: 'LONG SHOT',
    japaneseTitle: '超長距離撃破',
    color: '#A78BFA',
    masteryXpBonus: 45,
    achievementTitle: 'スタースナイパー',
  },
  RETURN_TO_SENDER: {
    id: 'RETURN_TO_SENDER',
    label: 'RETURN TO SENDER',
    japaneseTitle: '打ち返し撃破',
    color: '#34D399',
    masteryXpBonus: 70,
    achievementTitle: 'リターナー',
  },
  COSMIC_DOMINO: {
    id: 'COSMIC_DOMINO',
    label: 'COSMIC DOMINO',
    japaneseTitle: '宇宙ドミノ',
    color: '#F472B6',
    masteryXpBonus: 110,
    achievementTitle: 'ドミノ設計者',
  },
  LAST_HOPE: {
    id: 'LAST_HOPE',
    label: 'LAST HOPE',
    japaneseTitle: '起死回生',
    color: '#22D3EE',
    masteryXpBonus: 80,
    achievementTitle: 'ラストホープ',
  },
};

export const SPECIAL_KO_CONFIG = {
  attackerTtl: 8.0,
  longShotDist: 650,
  orbitalStrikeWindow: 3.0,
  lastHopeWindow: 5.0,
  planetBreakerWindow: 6.0,
  dominoMinChain: 3,
  baseKoMasteryXp: 40,
  rewardMultiplier: 1.0,
} as const;

export function masteryLevelFromXp(xp: number): { level: number; cur: number; need: number } {
  let lvl = 1;
  let rem = Math.max(0, Math.floor(xp));
  let need = 100;
  while (rem >= need && lvl < 50) {
    rem -= need;
    lvl += 1;
    need = Math.round(100 + (lvl - 1) * 45);
  }
  return { level: lvl, cur: rem, need };
}
