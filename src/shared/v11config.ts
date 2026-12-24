import { InkType } from './types';

// Configurable v1.1 physics parameters (1 meter = 40px)
export const PX_PER_METER = 40;

export const ROPE_CONFIG = {
  maxRangePx: 12 * PX_PER_METER,     // 12m
  minLenPx: 2 * PX_PER_METER,        // 2m
  maxLenPx: 14 * PX_PER_METER,       // 14m
  reelSpeedPx: 4 * PX_PER_METER,     // 4m/s
  cooldownSec: 0.4,
  swingPumpAccel: 620,
  releaseJumpVy: -680,
  ramSpeedThreshold: 440,
  maxActiveRopes: 1,
};

export const SURF_CONFIG = {
  minFlowSpeedPx: 2 * PX_PER_METER,  // 2m/s
  maxSurfSpeedPx: 12 * PX_PER_METER, // 12m/s
  baseMoveSpeedPx: 6 * PX_PER_METER, // 6m/s
  airLaunchMult: 1.1,
  accelLimit: 920,
  inkDrainPerSec: 6.5,
};

export const RAGDOLL_GRAB_CONFIG = {
  maxRangePx: 1.5 * PX_PER_METER + 35, // ~1.5m reach (+ body radius)
  cooldownSec: 5.0,
  maxHoldSec: 1.5,
  holdMoveMult: 0.68,
  throwSpeedPx: 1080,
  slamSpeedPx: 1180,
  throwRecoverySec: 0.24,
  regrabImmunitySec: 4.5,
};

export const MIX_CONFIG = {
  minAmountThreshold: 0.38,
  reactionCooldownSec: 2.2,
  maxReactionsPerTick: 3,
  inkConsumeAmount: 0.26,
};

export enum InkReactionId {
  SUPER_SLIDE = 'SUPER_SLIDE',
  MAGNETIC_FIELD = 'MAGNETIC_FIELD',
  FRAGMENT_BURST = 'FRAGMENT_BURST',
  BUBBLE_STORM = 'BUBBLE_STORM',
  FROZEN_TRACK = 'FROZEN_TRACK',
  INK_PRISON = 'INK_PRISON',
  BLAST_BOUNCE = 'BLAST_BOUNCE',
  GRAVITY_TORNADO = 'GRAVITY_TORNADO',
}

export interface InkReactionDef {
  id: InkReactionId;
  name: string;
  nameJa: string;
  pair: [InkType, InkType];
  color: string;
  radius: number;
  durationSec: number;
  effect: string;
}

export const INK_REACTIONS: InkReactionDef[] = [
  {
    id: InkReactionId.SUPER_SLIDE,
    name: 'SUPER SLIDE',
    nameJa: 'スーパースライド',
    pair: [InkType.SLIP, InkType.BOUNCE],
    color: '#38BDF8',
    radius: 110,
    durationSec: 2.4,
    effect: '超高速滑走＋強反発でピンボール加速を生み出す。',
  },
  {
    id: InkReactionId.MAGNETIC_FIELD,
    name: 'MAGNETIC FIELD',
    nameJa: 'マグネティックフィールド',
    pair: [InkType.GRAVITY, InkType.MAGNET],
    color: '#818CF8',
    radius: 190,
    durationSec: 3.0,
    effect: '周辺のプレイヤーと弾を引き寄せ、浮遊拘束する。',
  },
  {
    id: InkReactionId.FRAGMENT_BURST,
    name: 'FRAGMENT BURST',
    nameJa: 'フラグメントバースト',
    pair: [InkType.HARDEN, InkType.EXPLODE],
    color: '#FB7185',
    radius: 155,
    durationSec: 0.5,
    effect: '硬化インクが破片となって炸裂し、周囲へダメージ飛散。',
  },
  {
    id: InkReactionId.BUBBLE_STORM,
    name: 'BUBBLE STORM',
    nameJa: 'バブルストーム',
    pair: [InkType.FOAM, InkType.WIND],
    color: '#67E8F9',
    radius: 185,
    durationSec: 1.8,
    effect: '大量の泡インクが風圧に乗って広範囲を塗り替える。',
  },
  {
    id: InkReactionId.FROZEN_TRACK,
    name: 'FROZEN TRACK',
    nameJa: 'フローズントラック',
    pair: [InkType.FREEZE, InkType.SLIP],
    color: '#BAE6FD',
    radius: 145,
    durationSec: 3.5,
    effect: '摩擦ほぼゼロの氷結床を生成し、強制滑走させる。',
  },
  {
    id: InkReactionId.INK_PRISON,
    name: 'INK PRISON',
    nameJa: 'インクプリズン',
    pair: [InkType.STICKY, InkType.HARDEN],
    color: '#F59E0B',
    radius: 130,
    durationSec: 2.2,
    effect: '敵の移動・ジャンプを一時的に縛る強粘着拘束領域。',
  },
  {
    id: InkReactionId.BLAST_BOUNCE,
    name: 'BLAST BOUNCE',
    nameJa: 'ブラストバウンス',
    pair: [InkType.BOUNCE, InkType.EXPLODE],
    color: '#C084FC',
    radius: 170,
    durationSec: 0.6,
    effect: '強反発衝撃波を放ち、周囲の敵を高く吹き飛ばす。',
  },
  {
    id: InkReactionId.GRAVITY_TORNADO,
    name: 'GRAVITY TORNADO',
    nameJa: 'グラビティトルネード',
    pair: [InkType.GRAVITY, InkType.WIND],
    color: '#2DD4BF',
    radius: 205,
    durationSec: 3.2,
    effect: '局所的な渦巻き力場で敵と粒子を巻き上げ続ける。',
  },
];

export function matchInkReaction(a: InkType, b: InkType): InkReactionDef | null {
  if (a === b) return null;
  for (const r of INK_REACTIONS) {
    if ((r.pair[0] === a && r.pair[1] === b) || (r.pair[0] === b && r.pair[1] === a)) {
      return r;
    }
  }
  return null;
}

export enum SpecialComboId {
  PINBALL_MASTER = 'PINBALL_MASTER',
  METEOR_CRASH = 'METEOR_CRASH',
  SWING_BREAKER = 'SWING_BREAKER',
  COLOR_MIXER = 'COLOR_MIXER',
  DOUBLE_COLLISION = 'DOUBLE_COLLISION',
  SURF_IMPACT = 'SURF_IMPACT',
  GRAVITY_SLAM = 'GRAVITY_SLAM',
  RAGDOLL_THROW = 'RAGDOLL_THROW',
  CHAIN_REACTION = 'CHAIN_REACTION',
  INK_TORNADO = 'INK_TORNADO',
}

export interface SpecialComboDef {
  id: SpecialComboId;
  name: string;
  nameJa: string;
  bonusScore: number;
  inkBurst: number;
  condition: string;
}

export const SPECIAL_COMBOS: SpecialComboDef[] = [
  { id: SpecialComboId.PINBALL_MASTER, name: 'PINBALL MASTER', nameJa: 'ピンボールマスター', bonusScore: 220, inkBurst: 18, condition: '吹き飛んだ敵が壁に3回反射' },
  { id: SpecialComboId.METEOR_CRASH, name: 'METEOR CRASH', nameJa: 'メテオクラッシュ', bonusScore: 200, inkBurst: 20, condition: '高所から敵を叩き落とし床へ激突' },
  { id: SpecialComboId.SWING_BREAKER, name: 'SWING BREAKER', nameJa: 'スイングブレイカー', bonusScore: 240, inkBurst: 22, condition: 'ロープ振り子中の高速体当たり／攻撃' },
  { id: SpecialComboId.COLOR_MIXER, name: 'COLOR MIXER', nameJa: 'カラーミキサー', bonusScore: 210, inkBurst: 24, condition: '連続攻撃中に3種類以上のインクが関与' },
  { id: SpecialComboId.DOUBLE_COLLISION, name: 'DOUBLE COLLISION', nameJa: 'ダブルコリジョン', bonusScore: 250, inkBurst: 24, condition: '吹き飛んだ敵を別の敵へ衝突させる' },
  { id: SpecialComboId.SURF_IMPACT, name: 'SURF IMPACT', nameJa: 'サーフインパクト', bonusScore: 190, inkBurst: 18, condition: 'インクサーフィン高速滑走中に命中' },
  { id: SpecialComboId.GRAVITY_SLAM, name: 'GRAVITY SLAM', nameJa: 'グラビティスラム', bonusScore: 230, inkBurst: 22, condition: '重力変化ゾーンから床へ叩きつけ' },
  { id: SpecialComboId.RAGDOLL_THROW, name: 'RAGDOLL THROW', nameJa: 'ラグドールスロー', bonusScore: 220, inkBurst: 20, condition: '掴んだ敵を壁・床へ強投擲' },
  { id: SpecialComboId.CHAIN_REACTION, name: 'CHAIN REACTION', nameJa: 'チェーンリアクション', bonusScore: 260, inkBurst: 26, condition: 'インク混合反応を連続発動' },
  { id: SpecialComboId.INK_TORNADO, name: 'INK TORNADO', nameJa: 'インクトルネード', bonusScore: 240, inkBurst: 24, condition: '風圧／トルネード場と流体攻撃の連続命中' },
];

export const GIMMICK_GUIDE: Array<{ name: string; nameJa: string; desc: string }> = [
  { name: 'ROTATING GEAR', nameJa: '回転歯車', desc: '接触すると回転接線方向へ強い推進力・弾き力を加える。' },
  { name: 'PENDULUM HAMMER', nameJa: '振り子ハンマー', desc: '周期的に大振りし、直撃したプレイヤーをラグドール吹飛ばし。' },
  { name: 'BREAK BRIDGE', nameJa: '壊れる橋', desc: '一定以上の衝撃・着地ダメージで崩壊し、数秒後に再構築。' },
  { name: 'INK WATERWHEEL', nameJa: 'インク水車', desc: '流れるインクの量と勢いで回転が加速し、足場と跳ね上げを生む。' },
  { name: 'GIANT FAN', nameJa: '巨大ファン', desc: 'プレイヤー・ラグドール・インク粒子へ強力な風圧を送る。' },
  { name: 'TILTING PLATFORM', nameJa: '可動傾き足場', desc: '乗っているプレイヤーの位置と重量でリアルタイムに傾く。' },
  { name: 'SPRING FLOOR', nameJa: 'バネ床', desc: '落下速度に応じてより高く弾み返す高速跳躍ギミック。' },
  { name: 'GRAVITY GENERATOR', nameJa: '重力発生装置', desc: '周囲の重力ベクトルを反転・軽減し空中戦を劇的に変化。' },
];
