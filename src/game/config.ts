/**
 * ASTEROID MAYHEM v1.1 — Central balance & physics tuning config.
 * Adjust HP, shard counts, meteor impact damage, orbit feel, and performance caps here.
 */

export const ASTEROID_HP_BY_SIZE = {
  smallMeteor: 40,
  small: 100,
  medium: 250,
  large: 600,
  giant: 1500,
} as const;

export const FRAGMENT_COUNT_BY_SIZE: Record<'small' | 'medium' | 'large' | 'giant', [number, number]> = {
  small: [2, 3],
  medium: [3, 5],
  large: [4, 7],
  giant: [5, 10],
};

export const DESTRUCTION_CONFIG = {
  maxPhysicalFragments: 80,
  maxTotalAsteroids: 110,
  maxSplitDepth: 2,
  smallFragmentTtl: 20, // seconds
  smallFragmentRadiusThreshold: 44,
  minAttachableRadius: 22,
  minVisualOnlyRadius: 14,
  collisionDamageMinSpeed: 135,
  collisionDamageScale: 0.14,
  splitterDamageMultiplier: 1.5,
  destructionModeHpScale: 0.55,
  fragileHpScale: 0.45,
  heavyHpScale: 2.2,
  heavyMassScale: 4.5,
} as const;

export const METEOR_IMPACT_CONFIG = {
  minDamageSpeed: 120,
  minDamage: 8,
  maxDamage: 35,
  speedDamageDivisor: 34,
  massDamageBase: 1.0,
  attackerTtl: 8.0, // seconds
  pairHitCooldown: 0.35, // prevents multi-frame duplicate damage from one impact
  rallySpeedMultiplier: 1.25,
  maxMeteorSpeed: 1150,
  maxLaunchImpulse: 980,
  restitutionRock: 0.86,
  restitutionStaticWall: 0.88,
  restitutionBounceAsteroid: 1.42,
  maxBounceSpeed: 980,
} as const;

export const ORBIT_CONFIG = {
  captureExtraRange: 185,
  maxMaintainExtraRange: 270,
  safetyPadding: 44,
  radialSpring: 14.0,
  radialDamping: 5.6,
  tangentialAccel: 560,
  minOrbitSpeed: 310,
  maxOrbitSpeed: 880,
  passiveSpeedMultiplier: 1.22,
  passiveCaptureBonus: 48,
} as const;

export const SPECIAL_ASTEROID_CONFIG = {
  iceWalkSpeed: 465,
  iceSlideDamping: 2.6,
  magnetDefaultRadius: 280,
  magnetPullStrength: 420,
  magnetProjectilePull: 220,
  bouncePlayerImpulse: 760,
  bounceMaxSpeed: 980,
} as const;

export const TUTORIAL_STEPS = [
  { id: 'move', title: '小惑星の上を移動する', hint: 'A / D（iPadは左スティック）で左右に歩いてみましょう' },
  { id: 'adhesion', title: '重力吸着ON/OFF・ジャンプ', hint: 'Qまたは吸着ボタンで宇宙空間へ離脱し、Spaceでジャンプします' },
  { id: 'recoil', title: '武器の反動で飛ぶ', hint: '無重力状態で射撃すると反動で逆方向に加速します' },
  { id: 'orbit', title: '軌道移動を使う', hint: '小惑星の近くで F（iPadはORBITボタン）を押して周回しましょう' },
  { id: 'meteor', title: '隕石を撃って吹き飛ばす', hint: '光る隕石に攻撃して敵や別の惑星へぶつけましょう' },
  { id: 'destroy', title: '小惑星を破壊する', hint: 'ひび割れた小惑星のHPを0にして多角形破片に分裂させましょう' },
] as const;

export const DEFAULT_KEYBINDS = {
  orbit: 'KeyF',
  adhesion: 'KeyQ',
  dash: 'KeyE',
  jump: 'Space',
  grab: 'KeyG',
  pilot: 'KeyG',
  placeDevice: 'KeyB',
  toggleDevice: 'KeyT',
} as const;

export const PHYSICS_V13_CONFIG = {
  maxAsteroidOmega: 5.5,
  maxAsteroidSpeed: 1120,
  angularDamping: 0.996,
  linearSpaceDamping: 0.999,
  maxTorqueImpulseScale: 1.35,
  starHeatDistExtra: 155,
  starHeatDamagePerSec: 6,
  shadowFadeAlpha: 0.22,
  shadowRevealDist: 230,
  emergencyThrusterCooldown: 12.0,
  emergencyThrusterMinDelay: 0.22,
  emergencyThrusterImpulse: 560,
  surfaceGrabRange: 105,
  surfaceGrabMaxRelSpeed: 680,
  ragdollBodyTorque: 2.8,
  wallKickWindow: 0.45,
  wallKickImpulse: 640,
  sandboxMaxDynamicObjects: 150,
  secondUniverseExpandRadius: 2350,
  spaceFreezeDrag: 0.28,
} as const;

