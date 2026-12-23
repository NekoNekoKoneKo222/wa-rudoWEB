import { ElementId } from './types';

export interface ElementDef {
  id: ElementId;
  name: string;
  englishName: string;
  color: string;
  cooldown: number;
  desc: string;
}

export const ELEMENTS: Record<ElementId, ElementDef> = {
  white: {
    id: 'white',
    name: 'リペア',
    englishName: 'WHITE · REPAIR',
    color: '#F2F0E6',
    cooldown: 12,
    desc: '周囲の自分・味方の描画物の耐久を40回復',
  },
  red: {
    id: 'red',
    name: 'バーニング',
    englishName: 'RED · BURNING',
    color: '#EF6F6C',
    cooldown: 15,
    desc: '次の攻撃に炎上効果（継続ダメージ）を付与',
  },
  blue: {
    id: 'blue',
    name: 'フリーズ',
    englishName: 'BLUE · FREEZE',
    color: '#6BC5E8',
    cooldown: 16,
    desc: '周囲の敵の移動速度を2秒間30%低下',
  },
  green: {
    id: 'green',
    name: 'リカバリー',
    englishName: 'GREEN · RECOVERY',
    color: '#7AD190',
    cooldown: 25,
    desc: '自分のHPを20回復する',
  },
  yellow: {
    id: 'yellow',
    name: 'スパーク',
    englishName: 'YELLOW · SPARK',
    color: '#F7D560',
    cooldown: 14,
    desc: '照準方向に高速の電撃ボルトを放つ',
  },
  purple: {
    id: 'purple',
    name: 'グラビティ',
    englishName: 'PURPLE · GRAVITY',
    color: '#C18CE8',
    cooldown: 20,
    desc: '前方の敵を0.7秒間引き寄せる重力渦を生成',
  },
};

export const ELEMENT_LIST: ElementDef[] = Object.values(ELEMENTS);
