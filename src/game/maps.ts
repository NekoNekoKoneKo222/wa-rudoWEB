import { ASTEROID_HP_BY_SIZE, DESTRUCTION_CONFIG, SPECIAL_ASTEROID_CONFIG } from './config';
import {
  computeBoundingRadius,
  computePolygonInertia,
  createIrregularPolygon,
  createRegularPolygon,
  polygonCentroidAndArea,
} from './geometry';
import { MATERIALS } from './materials';
import {
  AsteroidKind,
  AsteroidMaterial,
  AsteroidState,
  CustomMapData,
  HazardField,
  MapId,
  RaceCheckpoint,
  StarLight,
  Vec2,
} from './types';

export interface MapMeta {
  id: MapId;
  name: string;
  subtitle: string;
  description: string;
  boundsRadius: number;
  accent: string;
}

export const MAP_LIST: MapMeta[] = [
  {
    id: 'orbital',
    name: 'ORBITAL FIELD',
    subtitle: '標準アリーナ',
    description: '大小の小惑星をバランスよく配置した初心者向けマップ。',
    boundsRadius: 1550,
    accent: '#38BDF8',
  },
  {
    id: 'rotating_belt',
    name: 'ROTATING BELT',
    subtitle: '回転小惑星帯',
    description: '異なる速度で回転する小惑星を使い、勢いよく飛び回れるマップ。',
    boundsRadius: 1620,
    accent: '#F59E0B',
  },
  {
    id: 'broken_planet',
    name: 'BROKEN PLANET',
    subtitle: '破壊可能な巨大惑星',
    description: '不規則な巨大惑星の破片と氷地形、破壊して分裂する岩塊が浮かぶマップ。',
    boundsRadius: 1680,
    accent: '#F472B6',
  },
  {
    id: 'shattered_belt',
    name: 'SHATTERED BELT',
    subtitle: '崩壊小惑星帯',
    description: '脆く破壊可能な小惑星が多数浮かび、戦闘が進むと破片が増殖する戦場。',
    boundsRadius: 1660,
    accent: '#FB923C',
  },
  {
    id: 'orbital_highway',
    name: 'ORBITAL HIGHWAY',
    subtitle: '軌道ハイウェイ',
    description: '巨大な重量小惑星を軌道移動で渡り歩く超高速バトルマップ。',
    boundsRadius: 1850,
    accent: '#818CF8',
  },
  {
    id: 'collision_zone',
    name: 'COLLISION ZONE',
    subtitle: '衝突領域',
    description: '移動小惑星同士が衝突し、反発岩や磁石岩が連鎖を起こす危険地帯。',
    boundsRadius: 1700,
    accent: '#34D399',
  },
  {
    id: 'saturn_ring',
    name: 'SATURN RING',
    subtitle: '土星の環',
    description: '高速で流れる隕石の環と水晶岩を乗りこなすダイナミックマップ。',
    boundsRadius: 1780,
    accent: '#FDE047',
  },
  {
    id: 'lost_station',
    name: 'LOST STATION',
    subtitle: '失われたステーション',
    description: '巨大な鉄構造物とウラン貯蔵庫が漂う危険な廃墟宙域。',
    boundsRadius: 1720,
    accent: '#94A3B8',
  },
  {
    id: 'binary_star',
    name: 'BINARY STAR',
    subtitle: '連星系',
    description: '2つの恒星が重力と影を織りなす昼夜・灼熱の戦場。',
    boundsRadius: 1820,
    accent: '#FB923C',
  },
  {
    id: 'dead_moon',
    name: 'DEAD MOON',
    subtitle: '死の月面',
    description: '巨大な衛星と反重力鉱石・暗黒物質が織りなす重厚なマップ。',
    boundsRadius: 1760,
    accent: '#CBD5E1',
  },
  {
    id: 'event_horizon',
    name: 'EVENT HORIZON',
    subtitle: '事象の地平面',
    description: '中央にブラックホールが鎮座する超重力極限アリーナ。',
    boundsRadius: 1820,
    accent: '#C084FC',
  },
  {
    id: 'hollow_planet',
    name: 'HOLLOW PLANET',
    subtitle: '空洞惑星',
    description: '内側へ侵入して内壁に重力吸着できる巨大空洞惑星の内部戦場。',
    boundsRadius: 1740,
    accent: '#22D3EE',
  },
  {
    id: 'custom',
    name: 'CUSTOM MAP',
    subtitle: 'カスタムマップ',
    description: '保存・インポートしたカスタムマップで対戦します。',
    boundsRadius: 1700,
    accent: '#38BDF8',
  },
];

export function getMapStars(mapId: MapId): StarLight[] {
  switch (mapId) {
    case 'binary_star':
      return [
        { id: 'bs_1', x: -560, y: -120, radius: 118, intensity: 1.25, gravityStrength: 340, color: '#FDE047' },
        { id: 'bs_2', x: 560, y: 120, radius: 98, intensity: 1.1, gravityStrength: 280, color: '#FB923C' },
      ];
    case 'saturn_ring':
      return [{ id: 'sr_sun', x: -1350, y: -920, radius: 130, intensity: 1.15, gravityStrength: 0, color: '#FEF08A' }];
    case 'lost_station':
      return [{ id: 'ls_sun', x: 1280, y: -880, radius: 110, intensity: 0.95, gravityStrength: 0, color: '#BAE6FD' }];
    case 'dead_moon':
      return [{ id: 'dm_sun', x: -1250, y: -600, radius: 105, intensity: 0.85, gravityStrength: 0, color: '#E2E8F0' }];
    case 'event_horizon':
      return [{ id: 'eh_sun', x: 0, y: -1320, radius: 110, intensity: 1.0, gravityStrength: 0, color: '#E9D5FF' }];
    case 'hollow_planet':
      return [{ id: 'hp_sun', x: 1180, y: -760, radius: 100, intensity: 1.0, gravityStrength: 0, color: '#A5F3FC' }];
    default:
      return [{ id: `${mapId}_sun`, x: -1280, y: -880, radius: 100, intensity: 0.9, gravityStrength: 0, color: '#FEF08A' }];
  }
}

export const MAPS_BY_ID: Record<MapId, MapMeta> = MAP_LIST.reduce(
  (acc, m) => {
    acc[m.id] = m;
    return acc;
  },
  {} as Record<MapId, MapMeta>
);

export function computeDefaultAsteroidHp(kind: AsteroidKind, radius: number): number {
  if (kind === 'unbreakable') return 999999;
  let base: number = ASTEROID_HP_BY_SIZE.medium;
  if (kind === 'meteor') base = ASTEROID_HP_BY_SIZE.smallMeteor;
  else if (radius >= 165) base = ASTEROID_HP_BY_SIZE.giant;
  else if (radius >= 115) base = ASTEROID_HP_BY_SIZE.large;
  else if (radius >= 70) base = ASTEROID_HP_BY_SIZE.medium;
  else base = ASTEROID_HP_BY_SIZE.small;

  if (kind === 'fragile') return Math.max(30, Math.round(base * DESTRUCTION_CONFIG.fragileHpScale));
  if (kind === 'heavy') return Math.round(base * DESTRUCTION_CONFIG.heavyHpScale);
  return base;
}

function defaultMaterial(kind: AsteroidKind): AsteroidMaterial {
  switch (kind) {
    case 'ice':
      return 'ice';
    case 'magnet':
      return 'metal';
    case 'bounce':
      return 'rubber';
    case 'heavy':
      return 'dense';
    case 'unbreakable':
      return 'core';
    case 'fragile':
      return 'crystal';
    case 'crystal':
      return 'crystal';
    case 'uranium':
      return 'uranium';
    case 'antigravity':
      return 'antigravity';
    case 'dark_matter':
      return 'dark_matter';
    case 'hollow':
      return 'hollow';
    case 'moon':
      return 'dense';
    default:
      return 'rock';
  }
}

export function makeAsteroid(
  id: string,
  kind: AsteroidKind,
  x: number,
  y: number,
  verts: Vec2[],
  opts: Partial<AsteroidState> = {}
): AsteroidState {
  const radius = computeBoundingRadius(verts);
  const { area } = polygonCentroidAndArea(verts);
  const isUnbreakable = kind === 'unbreakable' || opts.breakable === false;
  const material = opts.material ?? defaultMaterial(kind);
  const matProps = MATERIALS[material];
  const maxHp =
    opts.maxHp ??
    Math.round(computeDefaultAsteroidHp(kind, radius) * (kind === 'unbreakable' ? 1 : matProps.hpScale));

  const palette: Record<AsteroidKind, { color: string; rim: string }> = {
    static: { color: '#263244', rim: '#4B6483' },
    rotating: { color: '#332C44', rim: '#8173B5' },
    moving: { color: '#233B3B', rim: '#4CA19E' },
    destructible: { color: '#422B24', rim: '#D97B4A' },
    ice: { color: '#1E3A4C', rim: '#7DD3FC' },
    meteor: { color: '#4C1D24', rim: '#FB7185' },
    fragile: { color: '#47301E', rim: '#FBBF24' },
    magnet: { color: '#2B2447', rim: '#C084FC' },
    bounce: { color: '#133A2E', rim: '#34D399' },
    heavy: { color: '#1F2630', rim: '#94A3B8' },
    unbreakable: { color: '#1E293B', rim: '#FACC15' },
    crystal: { color: '#312E81', rim: '#C4B5FD' },
    uranium: { color: '#14532D', rim: '#4ADE80' },
    antigravity: { color: '#164E63', rim: '#22D3EE' },
    dark_matter: { color: '#18102A', rim: '#A855F7' },
    hollow: { color: '#292524', rim: '#D6D3D1' },
    moon: { color: '#334155', rim: '#CBD5E1' },
  };

  const baseMass = Math.max(1.2, (area / 1800) * matProps.density);
  const massMult =
    kind === 'heavy'
      ? DESTRUCTION_CONFIG.heavyMassScale
      : kind === 'unbreakable'
        ? 100
        : kind === 'fragile'
          ? 0.72
          : 1;
  const mass = opts.mass ?? baseMass * massMult;
  const inertia = opts.inertia ?? computePolygonInertia(verts, mass);
  const isHollow = opts.isHollow ?? (kind === 'hollow' || material === 'hollow');

  return {
    id,
    kind,
    x,
    y,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    omega: opts.omega ?? 0,
    localVertices: verts,
    radius,
    baseX: x,
    baseY: y,
    moveAmpX: opts.moveAmpX ?? 0,
    moveAmpY: opts.moveAmpY ?? 0,
    moveSpeed: opts.moveSpeed ?? 0,
    movePhase: opts.movePhase ?? 0,
    hp: isUnbreakable ? 999999 : maxHp,
    maxHp: isUnbreakable ? 999999 : maxHp,
    color: opts.color ?? (opts.material ? matProps.color : palette[kind].color),
    rimColor: opts.rimColor ?? (opts.material ? matProps.rimColor : palette[kind].rim),
    craterSeed: opts.craterSeed ?? Math.floor(Math.abs(x * 7 + y * 13)) + 17,
    mass,
    inertia,
    friction: opts.friction ?? matProps.friction,
    restitution: opts.restitution ?? matProps.restitution,
    material,
    innerMaterial: opts.innerMaterial,
    coreMaterial: opts.coreMaterial,
    frozen: opts.frozen ?? false,
    isHollow,
    innerRadius: isHollow ? opts.innerRadius ?? Math.round(radius * 0.68) : undefined,
    hollowEntranceAngles: isHollow ? opts.hollowEntranceAngles ?? [0, Math.PI] : undefined,
    fieldRadius:
      opts.fieldRadius ??
      (material === 'antigravity' || material === 'dark_matter'
        ? Math.max(150, Math.round(radius * 2.55))
        : undefined),
    splitDepth: opts.splitDepth ?? 0,
    maxSpeed: opts.maxSpeed ?? 1120,
    damageScale: opts.damageScale ?? 1,
    breakable: isUnbreakable ? false : opts.breakable ?? (kind !== 'static' && kind !== 'moving' ? true : radius < 160),
    attachable: opts.attachable ?? radius >= DESTRUCTION_CONFIG.minAttachableRadius,
    orbitable: opts.orbitable ?? (kind !== 'meteor' && radius >= 68),
    magnetRadius: opts.magnetRadius ?? (kind === 'magnet' ? SPECIAL_ASTEROID_CONFIG.magnetDefaultRadius : undefined),
    bouncePower: opts.bouncePower ?? (kind === 'bounce' ? SPECIAL_ASTEROID_CONFIG.bouncePlayerImpulse : undefined),
    knockable:
      opts.knockable ??
      (kind === 'meteor' || kind === 'destructible' || kind === 'fragile' || kind === 'uranium' || kind === 'crystal'),
    isArenaMeteor: opts.isArenaMeteor ?? false,
    launchedById: null,
    launchTimer: 0,
    launchGrace: 0,
    lastHitAt: 0,
    playerHitCooldowns: {},
    isStreamMeteor: opts.isStreamMeteor,
  };
}

export function buildTutorialAsteroids(): AsteroidState[] {
  return [
    // Safe main unbreakable octagon platform
    makeAsteroid('tut_core', 'unbreakable', 0, 0, createRegularPolygon(8, 170, Math.PI / 8), {
      color: '#203048',
      rimColor: '#38BDF8',
      craterSeed: 501,
      breakable: false,
      orbitable: true,
    }),
    // Orbit practice heavy planet
    makeAsteroid('tut_orbit', 'heavy', 470, -40, createRegularPolygon(8, 130, 0), {
      craterSeed: 502,
      breakable: false,
      orbitable: true,
      rimColor: '#818CF8',
    }),
    // Fragile asteroid to destroy & split
    makeAsteroid('tut_fragile', 'fragile', -380, -80, createRegularPolygon(6, 76, 0.2), {
      maxHp: 60,
      craterSeed: 503,
      knockable: false,
    }),
    // Safe backing wall for meteor ricochet practice
    makeAsteroid('tut_wall', 'bounce', -120, -420, createRegularPolygon(5, 95, 0.4), {
      breakable: false,
      craterSeed: 504,
    }),
    // Knockable arena meteors right next to spawn
    makeAsteroid('tut_m1', 'meteor', 230, -210, createIrregularPolygon(7, 34, 0.16, 511), {
      omega: 0.35,
      craterSeed: 511,
      knockable: true,
      isArenaMeteor: true,
      color: '#5C221E',
      rimColor: '#FB923C',
    }),
    makeAsteroid('tut_m2', 'meteor', -210, 170, createIrregularPolygon(7, 34, 0.15, 512), {
      omega: -0.35,
      craterSeed: 512,
      knockable: true,
      isArenaMeteor: true,
      color: '#5C221E',
      rimColor: '#FB923C',
    }),
    makeAsteroid('tut_ice', 'ice', 340, 290, createRegularPolygon(4, 100, Math.PI / 4), {
      craterSeed: 505,
      breakable: false,
    }),
  ];
}

export function buildRaceCheckpoints(mapId: MapId, asteroids: AsteroidState[]): RaceCheckpoint[] {
  const candidates = asteroids
    .filter((a) => !a.isArenaMeteor && a.kind !== 'meteor' && a.radius >= 80)
    .slice(0, 6);
  if (candidates.length === 0) {
    return [{ x: 0, y: -220, radius: 95 }];
  }
  const ordered =
    mapId === 'orbital_highway'
      ? candidates
      : [...candidates].sort((a, b) => Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x));
  return ordered.map((a, idx) => {
    const ang = Math.atan2(a.y, a.x) + (idx % 2 === 0 ? 0.2 : -0.2);
    const dist = a.radius + 78;
    return {
      x: a.x + Math.cos(ang) * dist,
      y: a.y + Math.sin(ang) * dist,
      radius: 86,
      asteroidId: a.id,
    };
  });
}

export function buildMapAsteroids(mapId: MapId): AsteroidState[] {
  if (mapId === 'orbital') {
    return [
      makeAsteroid('a_center', 'unbreakable', 0, 0, createRegularPolygon(8, 175, Math.PI / 8), {
        color: '#253144',
        rimColor: '#60A5FA',
        craterSeed: 101,
      }),
      makeAsteroid('a_tl', 'static', -480, -300, createRegularPolygon(5, 115, -Math.PI / 2), {
        craterSeed: 202,
        breakable: true,
        maxHp: 250,
      }),
      makeAsteroid('a_tr', 'rotating', 490, -290, createRegularPolygon(6, 120, 0.2), {
        omega: 0.24,
        craterSeed: 303,
        maxHp: 260,
      }),
      makeAsteroid('a_bl', 'unbreakable', -460, 320, createRegularPolygon(4, 118, Math.PI / 4), {
        craterSeed: 404,
      }),
      makeAsteroid('a_br', 'ice', 470, 330, createRegularPolygon(3, 125, -Math.PI / 6), {
        craterSeed: 505,
        maxHp: 240,
      }),
      makeAsteroid('a_top', 'moving', 0, -580, createIrregularPolygon(7, 92, 0.14, 606, 1.35, 0.72), {
        moveAmpX: 160,
        moveAmpY: 0,
        moveSpeed: 0.75,
        movePhase: 0,
        craterSeed: 606,
        breakable: false,
      }),
      makeAsteroid('a_bot', 'moving', 0, 610, createIrregularPolygon(6, 94, 0.12, 707, 1.3, 0.75), {
        moveAmpX: 180,
        moveAmpY: 0,
        moveSpeed: 0.65,
        movePhase: Math.PI,
        craterSeed: 707,
        breakable: false,
      }),
      makeAsteroid('a_ol', 'static', -880, 20, createIrregularPolygon(6, 108, 0.18, 808), {
        craterSeed: 808,
        breakable: false,
      }),
      makeAsteroid('a_or', 'static', 890, -10, createRegularPolygon(7, 110, 0.4), {
        craterSeed: 909,
        breakable: false,
      }),
      makeAsteroid('a_d1', 'destructible', -255, -260, createRegularPolygon(5, 58, 0.1), {
        maxHp: 90,
        craterSeed: 111,
      }),
      makeAsteroid('a_d2', 'destructible', 265, 255, createRegularPolygon(5, 58, 0.6), {
        maxHp: 90,
        craterSeed: 112,
      }),
      makeAsteroid('orb_m1', 'meteor', -270, 80, createIrregularPolygon(7, 34, 0.16, 131), {
        omega: 0.4,
        craterSeed: 131,
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('orb_m2', 'meteor', 280, -70, createIrregularPolygon(7, 36, 0.18, 132), {
        omega: -0.35,
        craterSeed: 132,
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('orb_m3', 'meteor', 10, -340, createIrregularPolygon(6, 32, 0.15, 133), {
        omega: 0.5,
        craterSeed: 133,
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
    ];
  }

  if (mapId === 'rotating_belt') {
    const list: AsteroidState[] = [
      makeAsteroid('rb_core', 'unbreakable', 0, 0, createRegularPolygon(8, 165, 0), {
        omega: -0.32,
        rimColor: '#F59E0B',
        color: '#32293C',
        craterSeed: 1001,
      }),
    ];
    const ringCount = 6;
    for (let i = 0; i < ringCount; i++) {
      const a = (i / ringCount) * Math.PI * 2;
      const dist = 505;
      const sides = i % 3 === 0 ? 6 : i % 3 === 1 ? 4 : 5;
      const size = i % 2 === 0 ? 118 : 102;
      const kind: AsteroidKind = i === 2 ? 'ice' : i === 5 ? 'bounce' : 'rotating';
      list.push(
        makeAsteroid(
          `rb_ring_${i}`,
          kind,
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          createRegularPolygon(sides, size, a),
          {
            omega: (i % 2 === 0 ? 1 : -1) * (0.35 + (i % 3) * 0.18),
            craterSeed: 1100 + i * 37,
            breakable: i !== 0 && i !== 3,
          }
        )
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const dist = 900;
      list.push(
        makeAsteroid(
          `rb_outer_${i}`,
          'moving',
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          createIrregularPolygon(6, 98, 0.16, 1400 + i * 53),
          {
            omega: (i % 2 === 0 ? 1 : -1) * 0.22,
            moveAmpX: Math.sin(a) * 140,
            moveAmpY: -Math.cos(a) * 140,
            moveSpeed: 0.72,
            movePhase: i * 1.4,
            craterSeed: 1400 + i * 53,
            breakable: false,
          }
        )
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      list.push(
        makeAsteroid(
          `rb_m_${i}`,
          'meteor',
          Math.cos(a) * 305,
          Math.sin(a) * 305,
          createIrregularPolygon(7, 34, 0.16, 1600 + i * 29),
          {
            omega: i % 2 === 0 ? 0.45 : -0.4,
            craterSeed: 1600 + i * 29,
            knockable: true,
            isArenaMeteor: true,
            color: '#5C221E',
            rimColor: '#FB923C',
          }
        )
      );
    }
    return list;
  }

  if (mapId === 'shattered_belt') {
    const list: AsteroidState[] = [
      makeAsteroid('sb_safe1', 'unbreakable', -580, 0, createRegularPolygon(7, 130, 0.2), {
        craterSeed: 3001,
      }),
      makeAsteroid('sb_safe2', 'unbreakable', 580, 0, createRegularPolygon(7, 130, -0.2), {
        craterSeed: 3002,
      }),
      makeAsteroid('sb_core', 'heavy', 0, 0, createRegularPolygon(8, 125, Math.PI / 8), {
        craterSeed: 3003,
        maxHp: 600,
      }),
    ];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const dist = i % 2 === 0 ? 330 : 720;
      list.push(
        makeAsteroid(
          `sb_frag_${i}`,
          i % 3 === 0 ? 'destructible' : 'fragile',
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          createIrregularPolygon(6, 62 + (i % 3) * 18, 0.22, 3100 + i * 41),
          {
            omega: (i % 2 === 0 ? 1 : -1) * 0.2,
            craterSeed: 3100 + i * 41,
          }
        )
      );
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      list.push(
        makeAsteroid(`sb_m_${i}`, 'meteor', Math.cos(a) * 240, Math.sin(a) * 240, createIrregularPolygon(7, 34, 0.16, 3200 + i), {
          omega: 0.45,
          craterSeed: 3200 + i,
          knockable: true,
          isArenaMeteor: true,
          color: '#5C221E',
          rimColor: '#FB923C',
        })
      );
    }
    return list;
  }

  if (mapId === 'orbital_highway') {
    return [
      makeAsteroid('oh_1', 'unbreakable', -640, -280, createRegularPolygon(9, 175, 0), {
        craterSeed: 4001,
        rimColor: '#818CF8',
      }),
      makeAsteroid('oh_2', 'heavy', 0, -520, createRegularPolygon(8, 165, 0.3), {
        craterSeed: 4002,
        breakable: false,
      }),
      makeAsteroid('oh_3', 'unbreakable', 660, -240, createRegularPolygon(9, 175, 0.5), {
        craterSeed: 4003,
        rimColor: '#818CF8',
      }),
      makeAsteroid('oh_4', 'heavy', 540, 420, createRegularPolygon(8, 160, 0.2), {
        craterSeed: 4004,
        breakable: false,
      }),
      makeAsteroid('oh_5', 'heavy', -540, 420, createRegularPolygon(8, 160, 0.7), {
        craterSeed: 4005,
        breakable: false,
      }),
      makeAsteroid('oh_mag', 'magnet', 0, 80, createRegularPolygon(6, 108, 0), {
        craterSeed: 4006,
        breakable: false,
      }),
      makeAsteroid('oh_b1', 'bounce', 0, -190, createRegularPolygon(5, 62, 0.1), {
        craterSeed: 4007,
        breakable: false,
      }),
      makeAsteroid('oh_m1', 'meteor', -280, -30, createIrregularPolygon(7, 34, 0.16, 4101), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('oh_m2', 'meteor', 290, 20, createIrregularPolygon(7, 35, 0.16, 4102), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('oh_m3', 'meteor', 0, 390, createIrregularPolygon(6, 33, 0.15, 4103), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
    ];
  }

  if (mapId === 'collision_zone') {
    return [
      makeAsteroid('cz_safe_l', 'unbreakable', -780, 0, createRegularPolygon(7, 130, 0.3), {
        craterSeed: 5001,
      }),
      makeAsteroid('cz_safe_r', 'unbreakable', 780, 0, createRegularPolygon(7, 130, -0.3), {
        craterSeed: 5002,
      }),
      makeAsteroid('cz_mag', 'magnet', 0, 0, createRegularPolygon(6, 100, 0), {
        craterSeed: 5003,
        breakable: false,
      }),
      makeAsteroid('cz_mv1', 'moving', -260, -280, createIrregularPolygon(6, 86, 0.16, 5011), {
        moveAmpX: 250,
        moveAmpY: 0,
        moveSpeed: 0.95,
        movePhase: 0,
        breakable: false,
      }),
      makeAsteroid('cz_mv2', 'moving', 260, 280, createIrregularPolygon(6, 86, 0.16, 5012), {
        moveAmpX: 250,
        moveAmpY: 0,
        moveSpeed: 0.95,
        movePhase: Math.PI,
        breakable: false,
      }),
      makeAsteroid('cz_mv3', 'moving', -340, 260, createIrregularPolygon(5, 76, 0.15, 5013), {
        moveAmpX: 0,
        moveAmpY: 250,
        moveSpeed: 0.85,
        movePhase: 0.8,
        breakable: false,
      }),
      makeAsteroid('cz_mv4', 'moving', 340, -260, createIrregularPolygon(5, 76, 0.15, 5014), {
        moveAmpX: 0,
        moveAmpY: 250,
        moveSpeed: 0.85,
        movePhase: Math.PI + 0.8,
        breakable: false,
      }),
      makeAsteroid('cz_b1', 'bounce', 0, -490, createRegularPolygon(5, 78, 0.2), {
        craterSeed: 5021,
        breakable: false,
      }),
      makeAsteroid('cz_b2', 'bounce', 0, 490, createRegularPolygon(5, 78, -0.2), {
        craterSeed: 5022,
        breakable: false,
      }),
      makeAsteroid('cz_d1', 'fragile', -190, 0, createRegularPolygon(5, 56, 0.4), { craterSeed: 5031 }),
      makeAsteroid('cz_d2', 'fragile', 190, 0, createRegularPolygon(5, 56, 1.1), { craterSeed: 5032 }),
      makeAsteroid('cz_m1', 'meteor', 0, -240, createIrregularPolygon(7, 34, 0.16, 5101), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('cz_m2', 'meteor', 0, 240, createIrregularPolygon(7, 35, 0.17, 5102), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
      makeAsteroid('cz_m3', 'meteor', -420, -340, createIrregularPolygon(6, 33, 0.16, 5103), {
        knockable: true,
        isArenaMeteor: true,
        color: '#5C221E',
        rimColor: '#FB923C',
      }),
    ];
  }

  if (mapId === 'saturn_ring') {
    const list: AsteroidState[] = [
      makeAsteroid('sr_core', 'unbreakable', 0, 0, createRegularPolygon(10, 185, 0), {
        color: '#3A3122',
        rimColor: '#FDE047',
        innerMaterial: 'iron',
        coreMaterial: 'crystal',
      }),
      makeAsteroid('sr_c1', 'crystal', -470, -250, createRegularPolygon(6, 98, 0.3)),
      makeAsteroid('sr_c2', 'crystal', 470, 250, createRegularPolygon(6, 98, 0.8)),
      makeAsteroid('sr_ag1', 'antigravity', 470, -280, createRegularPolygon(5, 86, 0.2), { breakable: false }),
      makeAsteroid('sr_ag2', 'antigravity', -470, 280, createRegularPolygon(5, 86, -0.2), { breakable: false }),
      makeAsteroid('sr_u1', 'uranium', 0, -490, createIrregularPolygon(6, 70, 0.16, 6101)),
      makeAsteroid('sr_u2', 'uranium', 0, 490, createIrregularPolygon(6, 70, 0.16, 6102)),
    ];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      list.push(
        makeAsteroid(
          `sr_ring_m_${i}`,
          'meteor',
          Math.cos(a) * 760,
          Math.sin(a) * 760,
          createIrregularPolygon(6, 34, 0.18, 6200 + i),
          {
            isArenaMeteor: true,
            isStreamMeteor: true,
            knockable: true,
            color: '#5C221E',
            rimColor: '#FACC15',
            omega: i % 2 === 0 ? 0.6 : -0.6,
          }
        )
      );
    }
    return list;
  }

  if (mapId === 'lost_station') {
    return [
      makeAsteroid('ls_hub', 'unbreakable', 0, 0, createRegularPolygon(8, 155, Math.PI / 8), {
        material: 'iron',
        rimColor: '#CBD5E1',
      }),
      makeAsteroid('ls_wing_l', 'static', -520, -140, createRegularPolygon(4, 128, Math.PI / 4), {
        material: 'iron',
        innerMaterial: 'metal',
        breakable: true,
        maxHp: 380,
      }),
      makeAsteroid('ls_wing_r', 'static', 520, 140, createRegularPolygon(4, 128, Math.PI / 4), {
        material: 'iron',
        innerMaterial: 'metal',
        breakable: true,
        maxHp: 380,
      }),
      makeAsteroid('ls_u1', 'uranium', -290, -340, createRegularPolygon(6, 68, 0.1)),
      makeAsteroid('ls_u2', 'uranium', 290, 340, createRegularPolygon(6, 68, 0.4)),
      makeAsteroid('ls_u3', 'uranium', 360, -310, createRegularPolygon(6, 62, 0.2)),
      makeAsteroid('ls_mag', 'magnet', -360, 310, createRegularPolygon(6, 92, 0), { breakable: false }),
      makeAsteroid('ls_c1', 'crystal', 0, -560, createRegularPolygon(5, 92, 0.5)),
      makeAsteroid('ls_c2', 'crystal', 0, 560, createRegularPolygon(5, 92, -0.5)),
      makeAsteroid('ls_m1', 'meteor', -240, 140, createIrregularPolygon(7, 34, 0.16, 7101), {
        isArenaMeteor: true,
        knockable: true,
      }),
      makeAsteroid('ls_m2', 'meteor', 240, -140, createIrregularPolygon(7, 34, 0.16, 7102), {
        isArenaMeteor: true,
        knockable: true,
      }),
    ];
  }

  if (mapId === 'binary_star') {
    return [
      makeAsteroid('bs_safe_t', 'unbreakable', 0, -490, createRegularPolygon(7, 138, 0.2), {
        material: 'iron',
        rimColor: '#FDE047',
      }),
      makeAsteroid('bs_safe_b', 'unbreakable', 0, 490, createRegularPolygon(7, 138, -0.2), {
        material: 'iron',
        rimColor: '#FB923C',
      }),
      makeAsteroid('bs_rot_l', 'rotating', -860, 260, createRegularPolygon(6, 120, 0), {
        omega: 0.36,
        material: 'crystal',
      }),
      makeAsteroid('bs_rot_r', 'rotating', 860, -260, createRegularPolygon(6, 120, 0.4), {
        omega: -0.36,
        material: 'crystal',
      }),
      makeAsteroid('bs_mid_1', 'destructible', -260, 0, createIrregularPolygon(6, 76, 0.18, 8101), {
        material: 'uranium',
      }),
      makeAsteroid('bs_mid_2', 'destructible', 260, 0, createIrregularPolygon(6, 76, 0.18, 8102), {
        material: 'ice',
      }),
      makeAsteroid('bs_m1', 'meteor', 0, -150, createIrregularPolygon(7, 34, 0.16, 8201), {
        isArenaMeteor: true,
        knockable: true,
      }),
      makeAsteroid('bs_m2', 'meteor', 0, 150, createIrregularPolygon(7, 34, 0.16, 8202), {
        isArenaMeteor: true,
        knockable: true,
      }),
    ];
  }

  if (mapId === 'dead_moon') {
    return [
      makeAsteroid('dm_moon', 'unbreakable', 0, 0, createRegularPolygon(10, 215, 0.1), {
        color: '#2B3544',
        rimColor: '#CBD5E1',
        material: 'dense',
      }),
      makeAsteroid('dm_dm1', 'dark_matter', -590, -180, createRegularPolygon(6, 88, 0.2), { breakable: false }),
      makeAsteroid('dm_dm2', 'dark_matter', 590, 180, createRegularPolygon(6, 88, 0.5), { breakable: false }),
      makeAsteroid('dm_ag1', 'antigravity', 420, -450, createRegularPolygon(5, 84, 0.1), { breakable: false }),
      makeAsteroid('dm_ag2', 'antigravity', -420, 450, createRegularPolygon(5, 84, -0.1), { breakable: false }),
      makeAsteroid('dm_r1', 'destructible', -520, -520, createIrregularPolygon(6, 82, 0.2, 9101), {
        material: 'rock',
        innerMaterial: 'iron',
        coreMaterial: 'crystal',
      }),
      makeAsteroid('dm_r2', 'destructible', 520, 520, createIrregularPolygon(6, 82, 0.2, 9102), {
        material: 'rock',
        innerMaterial: 'uranium',
        coreMaterial: 'crystal',
      }),
      makeAsteroid('dm_m1', 'meteor', -290, 190, createIrregularPolygon(7, 35, 0.16, 9201), {
        isArenaMeteor: true,
        knockable: true,
      }),
      makeAsteroid('dm_m2', 'meteor', 290, -190, createIrregularPolygon(7, 35, 0.16, 9202), {
        isArenaMeteor: true,
        knockable: true,
      }),
    ];
  }

  if (mapId === 'event_horizon') {
    const list: AsteroidState[] = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const dist = 560;
      const mat: AsteroidMaterial = i % 3 === 0 ? 'iron' : i % 3 === 1 ? 'crystal' : 'antigravity';
      list.push(
        makeAsteroid(
          `eh_ring_${i}`,
          i % 2 === 0 ? 'unbreakable' : 'rotating',
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          createRegularPolygon(i % 2 === 0 ? 7 : 5, i % 2 === 0 ? 118 : 96, a),
          {
            omega: (i % 2 === 0 ? 1 : -1) * 0.28,
            material: mat,
            breakable: i % 2 !== 0,
          }
        )
      );
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      list.push(
        makeAsteroid(
          `eh_out_${i}`,
          'dark_matter',
          Math.cos(a) * 980,
          Math.sin(a) * 980,
          createRegularPolygon(6, 94, a),
          { breakable: false }
        )
      );
    }
    list.push(
      makeAsteroid('eh_m1', 'meteor', 340, 0, createIrregularPolygon(7, 34, 0.16, 9301), {
        isArenaMeteor: true,
        knockable: true,
      }),
      makeAsteroid('eh_m2', 'meteor', -340, 0, createIrregularPolygon(7, 34, 0.16, 9302), {
        isArenaMeteor: true,
        knockable: true,
      })
    );
    return list;
  }

  if (mapId === 'hollow_planet') {
    return [
      makeAsteroid('hp_main', 'hollow', 0, 0, createRegularPolygon(12, 310, Math.PI / 12), {
        innerRadius: 215,
        hollowEntranceAngles: [0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5],
        breakable: false,
        color: '#292524',
        rimColor: '#22D3EE',
        orbitable: true,
      }),
      makeAsteroid('hp_sat1', 'crystal', -690, -180, createRegularPolygon(6, 112, 0.2)),
      makeAsteroid('hp_sat2', 'crystal', 690, 180, createRegularPolygon(6, 112, -0.2)),
      makeAsteroid('hp_sat3', 'heavy', 0, -680, createRegularPolygon(7, 118, 0), { breakable: false, material: 'iron' }),
      makeAsteroid('hp_sat4', 'heavy', 0, 680, createRegularPolygon(7, 118, 0.3), { breakable: false, material: 'iron' }),
      makeAsteroid('hp_u1', 'uranium', -520, 420, createRegularPolygon(6, 66, 0.2)),
      makeAsteroid('hp_u2', 'uranium', 520, -420, createRegularPolygon(6, 66, 0.4)),
      makeAsteroid('hp_m1', 'meteor', -90, 40, createIrregularPolygon(6, 30, 0.15, 9401), {
        isArenaMeteor: true,
        knockable: true,
      }),
      makeAsteroid('hp_m2', 'meteor', 490, 0, createIrregularPolygon(7, 34, 0.15, 9402), {
        isArenaMeteor: true,
        knockable: true,
      }),
    ];
  }

  // BROKEN PLANET (default fallback)
  return [
    makeAsteroid(
      'bp_giant1',
      'unbreakable',
      -260,
      -210,
      createIrregularPolygon(9, 210, 0.16, 2001, 1.15, 0.9),
      { color: '#2E2538', rimColor: '#E879F9', craterSeed: 2001 }
    ),
    makeAsteroid(
      'bp_giant2',
      'unbreakable',
      310,
      230,
      createIrregularPolygon(8, 195, 0.18, 2002, 1.12, 0.92),
      { color: '#2B2436', rimColor: '#F472B6', craterSeed: 2002 }
    ),
    makeAsteroid('bp_d1', 'fragile', 30, 10, createRegularPolygon(6, 86, 0.2), {
      maxHp: 110,
      craterSeed: 2010,
      innerMaterial: 'crystal',
    }),
    makeAsteroid('bp_d2', 'destructible', -420, 290, createIrregularPolygon(6, 98, 0.2, 2011), {
      maxHp: 220,
      craterSeed: 2011,
      innerMaterial: 'iron',
    }),
    makeAsteroid('bp_d3', 'destructible', 430, -300, createIrregularPolygon(7, 102, 0.2, 2012), {
      maxHp: 220,
      craterSeed: 2012,
      innerMaterial: 'uranium',
    }),
    makeAsteroid('bp_ice1', 'ice', 0, -570, createRegularPolygon(5, 112, 0.3), {
      omega: 0.16,
      craterSeed: 2020,
      maxHp: 250,
    }),
    makeAsteroid('bp_ice2', 'ice', -10, 620, createRegularPolygon(4, 115, Math.PI / 4), {
      omega: -0.14,
      craterSeed: 2021,
      maxHp: 250,
    }),
    makeAsteroid('bp_out1', 'rotating', -860, -120, createIrregularPolygon(6, 118, 0.22, 2030), {
      omega: 0.24,
      craterSeed: 2030,
      breakable: false,
    }),
    makeAsteroid('bp_out2', 'rotating', 880, 110, createIrregularPolygon(7, 122, 0.2, 2031), {
      omega: -0.22,
      craterSeed: 2031,
      breakable: false,
    }),
    makeAsteroid('bp_out3', 'moving', -740, 480, createRegularPolygon(3, 108, 0.5), {
      moveAmpX: 90,
      moveAmpY: -90,
      moveSpeed: 0.6,
      movePhase: 0.7,
      craterSeed: 2032,
      breakable: false,
    }),
    makeAsteroid('bp_out4', 'moving', 760, -490, createRegularPolygon(3, 108, -0.5), {
      moveAmpX: -90,
      moveAmpY: 90,
      moveSpeed: 0.6,
      movePhase: 2.3,
      craterSeed: 2033,
      breakable: false,
    }),
    makeAsteroid('bp_m1', 'meteor', -140, 290, createIrregularPolygon(7, 36, 0.18, 2101), {
      omega: 0.35,
      craterSeed: 2101,
      knockable: true,
      isArenaMeteor: true,
      color: '#5C221E',
      rimColor: '#FB923C',
    }),
    makeAsteroid('bp_m2', 'meteor', 240, -250, createIrregularPolygon(7, 34, 0.17, 2102), {
      omega: -0.42,
      craterSeed: 2102,
      knockable: true,
      isArenaMeteor: true,
      color: '#5C221E',
      rimColor: '#FB923C',
    }),
    makeAsteroid('bp_m3', 'meteor', -560, -60, createIrregularPolygon(6, 33, 0.16, 2103), {
      omega: 0.48,
      craterSeed: 2103,
      knockable: true,
      isArenaMeteor: true,
      color: '#5C221E',
      rimColor: '#FB923C',
    }),
  ];
}

export function buildWorldFromCustomMap(map: CustomMapData): {
  asteroids: AsteroidState[];
  stars: StarLight[];
  fields: HazardField[];
  spawns: Vec2[];
  boundsRadius: number;
} {
  const asteroids: AsteroidState[] = map.asteroids.map((a, idx) => {
    const verts =
      a.localVertices && a.localVertices.length >= 3
        ? a.localVertices.map((v) => ({ x: v.x, y: v.y }))
        : createRegularPolygon(a.sides || 7, a.radius || 80, 0);
    const kind: AsteroidKind = a.isHollow
      ? 'hollow'
      : a.material === 'ice'
        ? 'ice'
        : a.material === 'crystal'
          ? 'crystal'
          : a.material === 'uranium'
            ? 'uranium'
            : a.material === 'antigravity'
              ? 'antigravity'
              : a.material === 'dark_matter'
                ? 'dark_matter'
                : a.material === 'rubber'
                  ? 'bounce'
                  : a.breakable
                    ? 'destructible'
                    : 'unbreakable';
    return makeAsteroid(a.id || `cm_ast_${idx}`, kind, a.x, a.y, verts, {
      angle: a.angle,
      omega: a.omega,
      vx: a.vx,
      vy: a.vy,
      mass: a.mass,
      hp: a.hp,
      maxHp: a.maxHp,
      friction: a.friction,
      restitution: a.restitution,
      material: a.material,
      breakable: a.breakable,
      attachable: a.attachable,
      frozen: a.frozen,
      isHollow: a.isHollow,
    });
  });

  const fields: HazardField[] = map.gravityWells.map((g, idx) => ({
    id: g.id || `cm_well_${idx}`,
    kind: g.isBlackHole ? 'event_horizon' : g.strength < 0 ? 'repulsion_field' : 'gravity_shift',
    ownerId: null,
    x: g.x,
    y: g.y,
    radius: g.radius,
    strength: Math.abs(g.strength),
    damage: g.isBlackHole ? 24 : 0,
    ttl: 999999,
    maxTtl: 999999,
    color: g.isBlackHole ? '#A855F7' : g.strength < 0 ? '#22D3EE' : '#818CF8',
  }));

  return {
    asteroids,
    stars: map.stars.length > 0 ? map.stars.map((s) => ({ ...s })) : getMapStars('orbital'),
    fields,
    spawns: map.spawns.length > 0 ? map.spawns.map((s) => ({ ...s })) : [{ x: 0, y: -320 }],
    boundsRadius: map.boundsRadius || 1700,
  };
}
