import { DominationZone, MapId, MapPlatform, Vec2, WORLD_HEIGHT, WORLD_WIDTH } from './types';

export interface MapDef {
  id: MapId;
  name: string;
  desc: string;
  platforms: MapPlatform[];
  spawns: Vec2[];
  zones: DominationZone[];
  deathY: number;
  boardTint: string;
}

export function createMapPlatforms(mapId: MapId): MapPlatform[] {
  const def = MAPS[mapId];
  return def.platforms.map((p) => ({
    ...p,
    baseX: p.x,
    baseY: p.y,
    broken: false,
    breakWarning: 0,
  }));
}

export function createMapZones(mapId: MapId): DominationZone[] {
  return MAPS[mapId].zones.map((z) => ({ ...z }));
}

export const MAPS: Record<MapId, MapDef> = {
  classic: {
    id: 'classic',
    name: 'CLASSIC BOARD',
    desc: '標準的な黒板。平坦で自由描画が活きるバランス型。',
    boardTint: '#1D3D30',
    deathY: WORLD_HEIGHT + 160,
    platforms: [
      // Main ground shelf
      { id: 'floor', x: 800, y: 810, w: 1400, h: 48, shape: 'rect' },
      // Side ledges
      { id: 'left_low', x: 300, y: 625, w: 280, h: 20, oneWay: true, shape: 'rect' },
      { id: 'right_low', x: 1300, y: 625, w: 280, h: 20, oneWay: true, shape: 'rect' },
      // Center elevated board shelf
      { id: 'center_mid', x: 800, y: 495, w: 320, h: 20, oneWay: true, shape: 'rect' },
      // Upper corners
      { id: 'left_top', x: 460, y: 350, w: 210, h: 18, oneWay: true, shape: 'rect' },
      { id: 'right_top', x: 1140, y: 350, w: 210, h: 18, oneWay: true, shape: 'rect' },
    ],
    spawns: [
      { x: 240, y: 720 },
      { x: 1360, y: 720 },
      { x: 580, y: 720 },
      { x: 1020, y: 720 },
      { x: 300, y: 550 },
      { x: 1300, y: 550 },
      { x: 800, y: 420 },
      { x: 800, y: 720 },
    ],
    zones: [
      { id: 'zA', label: 'A', x: 300, y: 565, radius: 74, ownerTeam: -1, progress: 0 },
      { id: 'zB', label: 'B', x: 800, y: 435, radius: 80, ownerTeam: -1, progress: 0 },
      { id: 'zC', label: 'C', x: 1300, y: 565, radius: 74, ownerTeam: -1, progress: 0 },
    ],
  },
  floating: {
    id: 'floating',
    name: 'FLOATING LESSON',
    desc: '空中足場が多い立体ステージ。バネや橋を描いて駆け抜けろ。',
    boardTint: '#1B3A35',
    deathY: WORLD_HEIGHT + 160,
    platforms: [
      { id: 'f_mid_low', x: 800, y: 790, w: 420, h: 36, shape: 'rect' },
      { id: 'f_l_low', x: 280, y: 710, w: 260, h: 28, shape: 'rect' },
      { id: 'f_r_low', x: 1320, y: 710, w: 260, h: 28, shape: 'rect' },
      { id: 'f_l_mid', x: 520, y: 560, w: 240, h: 20, oneWay: true, shape: 'rect' },
      { id: 'f_r_mid', x: 1080, y: 560, w: 240, h: 20, oneWay: true, shape: 'rect' },
      { id: 'f_top', x: 800, y: 390, w: 300, h: 20, oneWay: true, shape: 'rect' },
      { id: 'f_l_top', x: 260, y: 420, w: 200, h: 18, oneWay: true, shape: 'rect' },
      { id: 'f_r_top', x: 1340, y: 420, w: 200, h: 18, oneWay: true, shape: 'rect' },
      { id: 'f_move', x: 800, y: 600, w: 180, h: 18, oneWay: true, shape: 'rect', moveAxis: 'x', moveAmp: 170, moveSpeed: 1.15, movePhase: 0 },
    ],
    spawns: [
      { x: 280, y: 630 },
      { x: 1320, y: 630 },
      { x: 800, y: 710 },
      { x: 520, y: 490 },
      { x: 1080, y: 490 },
      { x: 260, y: 350 },
      { x: 1340, y: 350 },
      { x: 800, y: 320 },
    ],
    zones: [
      { id: 'zA', label: 'A', x: 260, y: 360, radius: 74, ownerTeam: -1, progress: 0 },
      { id: 'zB', label: 'B', x: 800, y: 720, radius: 80, ownerTeam: -1, progress: 0 },
      { id: 'zC', label: 'C', x: 1340, y: 360, radius: 74, ownerTeam: -1, progress: 0 },
    ],
  },
  geometry: {
    id: 'geometry',
    name: 'GEOMETRY CHAOS',
    desc: '動く図形障害物が特徴の数学黒板。立体的な射線戦を楽しめる。',
    boardTint: '#1F393D',
    deathY: WORLD_HEIGHT + 160,
    platforms: [
      { id: 'g_floor_l', x: 380, y: 805, w: 540, h: 42, shape: 'rect' },
      { id: 'g_floor_r', x: 1220, y: 805, w: 540, h: 42, shape: 'rect' },
      { id: 'g_bridge', x: 800, y: 720, w: 230, h: 20, oneWay: true, shape: 'rect', moveAxis: 'y', moveAmp: 95, moveSpeed: 1.0, movePhase: 0 },
      { id: 'g_circ_l', x: 460, y: 515, w: 112, h: 112, shape: 'circle', radius: 56, moveAxis: 'y', moveAmp: 55, moveSpeed: 1.1, movePhase: 0.5 },
      { id: 'g_circ_r', x: 1140, y: 515, w: 112, h: 112, shape: 'circle', radius: 56, moveAxis: 'y', moveAmp: 55, moveSpeed: 1.1, movePhase: Math.PI + 0.5 },
      { id: 'g_tri_mid', x: 800, y: 385, w: 120, h: 100, shape: 'tri', moveAxis: 'x', moveAmp: 120, moveSpeed: 0.9, movePhase: 1.2 },
      { id: 'g_top_l', x: 240, y: 400, w: 220, h: 18, oneWay: true, shape: 'rect' },
      { id: 'g_top_r', x: 1360, y: 400, w: 220, h: 18, oneWay: true, shape: 'rect' },
    ],
    spawns: [
      { x: 210, y: 725 },
      { x: 1390, y: 725 },
      { x: 520, y: 725 },
      { x: 1080, y: 725 },
      { x: 240, y: 330 },
      { x: 1360, y: 330 },
      { x: 460, y: 410 },
      { x: 1140, y: 410 },
    ],
    zones: [
      { id: 'zA', label: 'A', x: 240, y: 340, radius: 74, ownerTeam: -1, progress: 0 },
      { id: 'zB', label: 'B', x: 800, y: 660, radius: 78, ownerTeam: -1, progress: 0 },
      { id: 'zC', label: 'C', x: 1360, y: 340, radius: 74, ownerTeam: -1, progress: 0 },
    ],
  },
  broken: {
    id: 'broken',
    name: 'BROKEN BOARD',
    desc: '時間経過で床が消滅するスリル満点の黒板。描いて生き残れ！',
    boardTint: '#233A2E',
    deathY: WORLD_HEIGHT + 160,
    platforms: [
      { id: 'b_core_l', x: 260, y: 800, w: 290, h: 42, shape: 'rect' },
      { id: 'b_mid_1', x: 540, y: 800, w: 210, h: 36, shape: 'rect', breakable: true },
      { id: 'b_mid_2', x: 800, y: 800, w: 230, h: 36, shape: 'rect', breakable: true },
      { id: 'b_mid_3', x: 1060, y: 800, w: 210, h: 36, shape: 'rect', breakable: true },
      { id: 'b_core_r', x: 1340, y: 800, w: 290, h: 42, shape: 'rect' },
      { id: 'b_l_mid', x: 420, y: 580, w: 240, h: 20, oneWay: true, shape: 'rect', breakable: true },
      { id: 'b_c_mid', x: 800, y: 510, w: 270, h: 20, oneWay: true, shape: 'rect' },
      { id: 'b_r_mid', x: 1180, y: 580, w: 240, h: 20, oneWay: true, shape: 'rect', breakable: true },
      { id: 'b_top_l', x: 300, y: 380, w: 200, h: 18, oneWay: true, shape: 'rect' },
      { id: 'b_top_r', x: 1300, y: 380, w: 200, h: 18, oneWay: true, shape: 'rect' },
    ],
    spawns: [
      { x: 260, y: 720 },
      { x: 1340, y: 720 },
      { x: 800, y: 440 },
      { x: 300, y: 310 },
      { x: 1300, y: 310 },
      { x: 540, y: 720 },
      { x: 1060, y: 720 },
      { x: 800, y: 720 },
    ],
    zones: [
      { id: 'zA', label: 'A', x: 300, y: 320, radius: 74, ownerTeam: -1, progress: 0 },
      { id: 'zB', label: 'B', x: 800, y: 450, radius: 78, ownerTeam: -1, progress: 0 },
      { id: 'zC', label: 'C', x: 1300, y: 320, radius: 74, ownerTeam: -1, progress: 0 },
    ],
  },
};

export const MAP_LIST: MapDef[] = Object.values(MAPS);

export function getMapIds(): MapId[] {
  return ['classic', 'floating', 'geometry', 'broken'];
}

export const DEFAULT_WORLD_BOUNDS = {
  minX: 40,
  maxX: WORLD_WIDTH - 40,
  minY: 40,
  maxY: WORLD_HEIGHT - 30,
};
