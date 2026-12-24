import { CONSTANTS, type MapBox, type MapDef, type MapId, type PortalNode } from './types';

function cloneBoxes(boxes: MapBox[]): MapBox[] {
  return boxes.map((b) => ({
    ...b,
    baseX: b.x,
    baseY: b.y,
    baseZ: b.z,
    vx: 0,
    vy: 0,
    vz: 0,
    destroyed: false,
    respawnTimer: 0,
    hp: b.maxHp ?? b.hp,
  }));
}

function clonePortals(portals: PortalNode[]): PortalNode[] {
  return portals.map((p) => ({ ...p }));
}

const FACTORY_DEF: MapDef = {
  id: 'factory',
  name: 'FACTORY SHIFT',
  subtitle: '工場ステージ — コンベア・コンテナ・昇降足場。3Dで機械の裏側へ回り込める',
  skyColor: '#0e1726',
  fogColor: '#0e1726',
  fogDensity: 0.011,
  ambientSky: '#93c5fd',
  ambientGround: '#334155',
  keyLightColor: '#ffedd5',
  boxes: [
    // Main continuous floor spanning Z for 3D flanking
    { id: 'f_floor', x: 0, y: -1, z: 0, w: 56, h: 2, d: 15, kind: 'ground', color: '#334155', accent: '#f59e0b' },
    // Rear gantry boundary walls
    { id: 'f_side_l', x: -27.5, y: 8, z: 0, w: 1.5, h: 18, d: 15, kind: 'wall', color: '#1e293b', accent: '#475569' },
    { id: 'f_side_r', x: 27.5, y: 8, z: 0, w: 1.5, h: 18, d: 15, kind: 'wall', color: '#1e293b', accent: '#475569' },
    // Conveyor belts on 2D lane
    { id: 'f_conv_l', x: -11, y: 0.15, z: 0, w: 10, h: 0.35, d: 2.6, kind: 'conveyor', color: '#1e293b', accent: '#f59e0b', conveyorSpeed: 4.4 },
    { id: 'f_conv_r', x: 11, y: 0.15, z: 0, w: 10, h: 0.35, d: 2.6, kind: 'conveyor', color: '#1e293b', accent: '#f59e0b', conveyorSpeed: -4.4 },
    // Shipping containers (impassable wall in 2D, walk right behind in 3D!)
    { id: 'f_cont_c', x: 0, y: 2.2, z: 0, w: 4.4, h: 4.4, d: 2.6, kind: 'container', color: '#b45309', accent: '#fbbf24' },
    { id: 'f_cont_l', x: -17, y: 1.8, z: 0, w: 4.2, h: 3.6, d: 2.5, kind: 'container', color: '#0369a1', accent: '#38bdf8' },
    { id: 'f_cont_r', x: 17, y: 1.8, z: 0, w: 4.2, h: 3.6, d: 2.5, kind: 'container', color: '#991b1b', accent: '#f87171' },
    // Elevated walkways spanning front/back depth
    { id: 'f_plat_ml', x: -8.5, y: 4.8, z: 0, w: 7.5, h: 0.65, d: 4.5, kind: 'platform', color: '#475569', accent: '#38bdf8' },
    { id: 'f_plat_mr', x: 8.5, y: 4.8, z: 0, w: 7.5, h: 0.65, d: 4.5, kind: 'platform', color: '#475569', accent: '#38bdf8' },
    { id: 'f_plat_top', x: 0, y: 8.6, z: 0, w: 11, h: 0.7, d: 5.5, kind: 'platform', color: '#334155', accent: '#a855f7' },
    // Back-lane catwalks (only reachable in 3D!)
    { id: 'f_back_l', x: -10, y: 2.6, z: -4.6, w: 8, h: 0.55, d: 3.2, kind: 'platform', color: '#3b0764', accent: '#c084fc' },
    { id: 'f_back_r', x: 10, y: 2.6, z: -4.6, w: 8, h: 0.55, d: 3.2, kind: 'platform', color: '#3b0764', accent: '#c084fc' },
    // Front flanking deck
    { id: 'f_front_c', x: 0, y: 2.0, z: 4.6, w: 10, h: 0.5, d: 2.8, kind: 'platform', color: '#1e293b', accent: '#38bdf8' },
    // Moving elevator lifts
    {
      id: 'f_elev_l',
      x: -22.2,
      y: 3.2,
      z: 0,
      w: 3.6,
      h: 0.55,
      d: 3.8,
      kind: 'elevator',
      color: '#d97706',
      accent: '#fde68a',
      moveAmpY: 3.2,
      moveSpeed: 1.4,
      movePhase: 0,
    },
    {
      id: 'f_elev_r',
      x: 22.2,
      y: 3.2,
      z: 0,
      w: 3.6,
      h: 0.55,
      d: 3.8,
      kind: 'elevator',
      color: '#d97706',
      accent: '#fde68a',
      moveAmpY: 3.2,
      moveSpeed: 1.4,
      movePhase: Math.PI,
    },
    // Destructible industrial crates
    { id: 'f_crate_1', x: -4.8, y: 0.8, z: 0, w: 1.6, h: 1.6, d: 1.6, kind: 'destructible', color: '#ca8a04', accent: '#fef08a', maxHp: 35, hp: 35 },
    { id: 'f_crate_2', x: 4.8, y: 0.8, z: 0, w: 1.6, h: 1.6, d: 1.6, kind: 'destructible', color: '#ca8a04', accent: '#fef08a', maxHp: 35, hp: 35 },
    { id: 'f_crate_3', x: 0, y: 9.75, z: 0, w: 1.5, h: 1.5, d: 1.5, kind: 'destructible', color: '#b91c1c', accent: '#fca5a5', maxHp: 40, hp: 40 },
    // Tall steel pillars in background/sides for spatial depth
    { id: 'f_pil_1', x: -13, y: 6.5, z: -6.2, w: 1.5, h: 14, d: 1.5, kind: 'pillar', color: '#1e293b', accent: '#f59e0b' },
    { id: 'f_pil_2', x: 13, y: 6.5, z: -6.2, w: 1.5, h: 14, d: 1.5, kind: 'pillar', color: '#1e293b', accent: '#f59e0b' },
  ],
  portals: [],
  spawnPoints: [
    { x: -12, y: 6.5, z: 0 },
    { x: 12, y: 6.5, z: 0 },
    { x: -20, y: 2.0, z: 0 },
    { x: 20, y: 2.0, z: 0 },
    { x: -6, y: 1.8, z: 0 },
    { x: 6, y: 1.8, z: 0 },
    { x: -2, y: 10.6, z: 0 },
    { x: 2, y: 10.6, z: 0 },
  ],
  weaponSpawns: [
    { x: 0, y: 5.5, z: 0, weaponId: 'RAILGUN' },
    { x: -8.5, y: 6.0, z: 0, weaponId: 'SHOTGUN' },
    { x: 8.5, y: 6.0, z: 0, weaponId: 'REVOLVER' },
    { x: -10, y: 3.8, z: -4.6, weaponId: 'DIMENSION_RIFLE' },
    { x: 10, y: 3.8, z: -4.6, weaponId: 'GRAPPLE_GUN' },
    { x: 0, y: 3.2, z: 4.6, weaponId: 'BOOMERANG_GUN' },
    { x: -17, y: 4.6, z: 0, weaponId: 'SNIPER' },
    { x: 17, y: 4.6, z: 0, weaponId: 'PORTAL_GUN' },
  ],
};

const PAPER_CITY_DEF: MapDef = {
  id: 'paper_city',
  name: 'PAPER CITY',
  subtitle: '紙の都市 — 2Dでは厚いビルだが3Dでは極薄。裏路地と隙間をすり抜けろ',
  skyColor: '#1e293b',
  fogColor: '#1e293b',
  fogDensity: 0.01,
  ambientSky: '#e0f2fe',
  ambientGround: '#475569',
  keyLightColor: '#fff7ed',
  boxes: [
    { id: 'p_floor', x: 0, y: -1, z: 0, w: 56, h: 2, d: 15, kind: 'ground', color: '#cbd5e1', accent: '#0ea5e9' },
    { id: 'p_side_l', x: -27.5, y: 8, z: 0, w: 1.5, h: 18, d: 15, kind: 'wall', color: '#e2e8f0', accent: '#334155' },
    { id: 'p_side_r', x: 27.5, y: 8, z: 0, w: 1.5, h: 18, d: 15, kind: 'wall', color: '#e2e8f0', accent: '#334155' },
    // Razor-thin origami building facades! Look solid in 2D, shockingly paper-thin in 3D!
    { id: 'p_bldg_l', x: -14, y: 3.5, z: 0, w: 5.5, h: 7.0, d: 0.45, kind: 'paper_wall', color: '#f1f5f9', accent: '#38bdf8' },
    { id: 'p_bldg_c', x: 0, y: 4.2, z: 0, w: 4.2, h: 8.4, d: 0.42, kind: 'paper_wall', color: '#fef3c7', accent: '#f59e0b' },
    { id: 'p_bldg_r', x: 14, y: 3.5, z: 0, w: 5.5, h: 7.0, d: 0.45, kind: 'paper_wall', color: '#ede9fe', accent: '#8b5cf6' },
    // Paper rooftops (thin horizontal platforms)
    { id: 'p_roof_l', x: -14, y: 7.2, z: 0, w: 6.8, h: 0.45, d: 3.8, kind: 'platform', color: '#f8fafc', accent: '#0ea5e9' },
    { id: 'p_roof_c', x: 0, y: 8.6, z: 0, w: 6.2, h: 0.45, d: 4.2, kind: 'platform', color: '#fffbeb', accent: '#f59e0b' },
    { id: 'p_roof_r', x: 14, y: 7.2, z: 0, w: 6.8, h: 0.45, d: 3.8, kind: 'platform', color: '#f5f3ff', accent: '#8b5cf6' },
    // Narrow paper-gap alleywalls (easier to pass using PAPER FLATTEN in 3D!)
    { id: 'p_gap_1a', x: -7, y: 2.5, z: -2.9, w: 0.5, h: 5.0, d: 4.2, kind: 'paper_gap_wall', color: '#e2e8f0', accent: '#ec4899', thinForFlatten: true },
    { id: 'p_gap_1b', x: -7, y: 2.5, z: 2.8, w: 0.5, h: 5.0, d: 4.2, kind: 'paper_gap_wall', color: '#e2e8f0', accent: '#ec4899', thinForFlatten: true },
    { id: 'p_gap_2a', x: 7, y: 2.5, z: -2.9, w: 0.5, h: 5.0, d: 4.2, kind: 'paper_gap_wall', color: '#e2e8f0', accent: '#ec4899', thinForFlatten: true },
    { id: 'p_gap_2b', x: 7, y: 2.5, z: 2.8, w: 0.5, h: 5.0, d: 4.2, kind: 'paper_gap_wall', color: '#e2e8f0', accent: '#ec4899', thinForFlatten: true },
    // Mid-height paper bridges
    { id: 'p_br_l', x: -7.5, y: 4.0, z: 0, w: 5.5, h: 0.4, d: 2.2, kind: 'platform', color: '#cbd5e1', accent: '#6366f1' },
    { id: 'p_br_r', x: 7.5, y: 4.0, z: 0, w: 5.5, h: 0.4, d: 2.2, kind: 'platform', color: '#cbd5e1', accent: '#6366f1' },
    // Rear origami skyline facades (depth landmarks!)
    { id: 'p_sky_l', x: -10, y: 3.0, z: -5.2, w: 7.5, h: 0.45, d: 2.6, kind: 'platform', color: '#e0e7ff', accent: '#818cf8' },
    { id: 'p_sky_r', x: 10, y: 3.0, z: -5.2, w: 7.5, h: 0.45, d: 2.6, kind: 'platform', color: '#fce7f3', accent: '#f472b6' },
    { id: 'p_front_strip', x: 0, y: 2.8, z: 4.8, w: 12, h: 0.45, d: 2.4, kind: 'platform', color: '#f1f5f9', accent: '#06b6d4' },
    // Destructible cardboard stacks
    { id: 'p_box_1', x: -20, y: 0.9, z: 0, w: 1.8, h: 1.8, d: 1.4, kind: 'destructible', color: '#d6a46f', accent: '#78350f', maxHp: 28, hp: 28 },
    { id: 'p_box_2', x: 20, y: 0.9, z: 0, w: 1.8, h: 1.8, d: 1.4, kind: 'destructible', color: '#d6a46f', accent: '#78350f', maxHp: 28, hp: 28 },
    { id: 'p_box_3', x: -3.8, y: 0.85, z: -3.2, w: 1.7, h: 1.7, d: 1.7, kind: 'destructible', color: '#d6a46f', accent: '#78350f', maxHp: 28, hp: 28 },
    { id: 'p_box_4', x: 3.8, y: 0.85, z: 3.2, w: 1.7, h: 1.7, d: 1.7, kind: 'destructible', color: '#d6a46f', accent: '#78350f', maxHp: 28, hp: 28 },
  ],
  portals: [],
  spawnPoints: [
    { x: -19, y: 2.0, z: 0 },
    { x: 19, y: 2.0, z: 0 },
    { x: -14, y: 8.6, z: 0 },
    { x: 14, y: 8.6, z: 0 },
    { x: -7.5, y: 5.5, z: 0 },
    { x: 7.5, y: 5.5, z: 0 },
    { x: 0, y: 10.2, z: 0 },
    { x: -4, y: 2.0, z: 0 },
  ],
  weaponSpawns: [
    { x: 0, y: 9.8, z: 0, weaponId: 'DIMENSION_RIFLE' },
    { x: -14, y: 8.4, z: 0, weaponId: 'SNIPER' },
    { x: 14, y: 8.4, z: 0, weaponId: 'SMG' },
    { x: -7.5, y: 5.2, z: 0, weaponId: 'REVOLVER' },
    { x: 7.5, y: 5.2, z: 0, weaponId: 'BOOMERANG_GUN' },
    { x: -10, y: 4.2, z: -5.2, weaponId: 'PORTAL_GUN' },
    { x: 10, y: 4.2, z: -5.2, weaponId: 'RAILGUN' },
    { x: 0, y: 4.0, z: 4.8, weaponId: 'GRAPPLE_GUN' },
  ],
};

const FRACTURED_SPACE_DEF: MapDef = {
  id: 'fractured_space',
  name: 'FRACTURED SPACE',
  subtitle: '崩壊した異次元空間 — 浮遊足場・移動する壁・常設次元ポータル',
  skyColor: '#0c0820',
  fogColor: '#120a2c',
  fogDensity: 0.012,
  ambientSky: '#c4b5fd',
  ambientGround: '#1e1b4b',
  keyLightColor: '#e0e7ff',
  boxes: [
    // Shattered central main island & outer islands
    { id: 's_floor_c', x: 0, y: -0.9, z: 0, w: 20, h: 1.8, d: 14, kind: 'ground', color: '#1e1b4b', accent: '#a855f7' },
    { id: 's_floor_l', x: -19, y: -0.4, z: 0, w: 12, h: 1.8, d: 12, kind: 'ground', color: '#1e1b4b', accent: '#38bdf8' },
    { id: 's_floor_r', x: 19, y: -0.4, z: 0, w: 12, h: 1.8, d: 12, kind: 'ground', color: '#1e1b4b', accent: '#ec4899' },
    // Moving safety bridges spanning the void gaps
    {
      id: 's_bridge_l',
      x: -11.5,
      y: 0.3,
      z: 0,
      w: 4.2,
      h: 0.55,
      d: 4.2,
      kind: 'elevator',
      color: '#4c1d95',
      accent: '#22d3ee',
      moveAmpY: 2.2,
      moveSpeed: 1.3,
      movePhase: 0,
    },
    {
      id: 's_bridge_r',
      x: 11.5,
      y: 0.3,
      z: 0,
      w: 4.2,
      h: 0.55,
      d: 4.2,
      kind: 'elevator',
      color: '#4c1d95',
      accent: '#f472b6',
      moveAmpY: 2.2,
      moveSpeed: 1.3,
      movePhase: Math.PI,
    },
    // Shifting walls oscillating in Z (changing the 2D battlefield over time!)
    {
      id: 's_shift_l',
      x: -5.5,
      y: 3.1,
      z: 0,
      w: 2.2,
      h: 5.2,
      d: 1.5,
      kind: 'shifting_wall',
      color: '#5b21b6',
      accent: '#c084fc',
      moveAmpZ: 4.5,
      moveSpeed: 0.75,
      movePhase: 0,
    },
    {
      id: 's_shift_r',
      x: 5.5,
      y: 3.1,
      z: 0,
      w: 2.2,
      h: 5.2,
      d: 1.5,
      kind: 'shifting_wall',
      color: '#5b21b6',
      accent: '#c084fc',
      moveAmpZ: 4.5,
      moveSpeed: 0.75,
      movePhase: Math.PI,
    },
    // Floating monolith platforms
    { id: 's_plat_c', x: 0, y: 5.4, z: 0, w: 7.4, h: 0.6, d: 4.2, kind: 'platform', color: '#312e81', accent: '#38bdf8' },
    { id: 's_plat_top', x: 0, y: 9.6, z: 0, w: 8.6, h: 0.65, d: 4.6, kind: 'platform', color: '#4c1d95', accent: '#e879f9' },
    {
      id: 's_plat_l',
      x: -16,
      y: 4.8,
      z: 0,
      w: 6.2,
      h: 0.6,
      d: 3.6,
      kind: 'elevator',
      color: '#1e1b4b',
      accent: '#22d3ee',
      moveAmpX: 2.4,
      moveSpeed: 0.9,
      movePhase: 0.5,
    },
    {
      id: 's_plat_r',
      x: 16,
      y: 4.8,
      z: 0,
      w: 6.2,
      h: 0.6,
      d: 3.6,
      kind: 'elevator',
      color: '#1e1b4b',
      accent: '#f472b6',
      moveAmpX: 2.4,
      moveSpeed: 0.9,
      movePhase: Math.PI + 0.5,
    },
    // Depth rift islands
    { id: 's_back_c', x: 0, y: 3.2, z: -4.8, w: 9.5, h: 0.6, d: 3.0, kind: 'platform', color: '#2e1065', accent: '#a855f7' },
    { id: 's_front_c', x: 0, y: 3.2, z: 4.8, w: 9.5, h: 0.6, d: 3.0, kind: 'platform', color: '#172554', accent: '#38bdf8' },
    // Destructible void crystals
    { id: 's_crys_1', x: 0, y: 1.0, z: 0, w: 1.5, h: 2.0, d: 1.5, kind: 'destructible', color: '#9333ea', accent: '#f0abfc', maxHp: 40, hp: 40 },
    { id: 's_crys_2', x: -19, y: 1.5, z: 0, w: 1.5, h: 2.0, d: 1.5, kind: 'destructible', color: '#0284c7', accent: '#7dd3fc', maxHp: 40, hp: 40 },
    { id: 's_crys_3', x: 19, y: 1.5, z: 0, w: 1.5, h: 2.0, d: 1.5, kind: 'destructible', color: '#db2777', accent: '#f9a8d4', maxHp: 40, hp: 40 },
  ],
  portals: [
    { id: 'map_p_blue', ownerId: 'MAP', color: 'blue', x: -22.5, y: 2.5, z: 0, normalX: 1, normalY: 0, linkedId: 'map_p_orange', permanent: true },
    { id: 'map_p_orange', ownerId: 'MAP', color: 'orange', x: 22.5, y: 2.5, z: 0, normalX: -1, normalY: 0, linkedId: 'map_p_blue', permanent: true },
  ],
  spawnPoints: [
    { x: -19, y: 3.0, z: 0 },
    { x: 19, y: 3.0, z: 0 },
    { x: -4, y: 1.8, z: 0 },
    { x: 4, y: 1.8, z: 0 },
    { x: 0, y: 7.0, z: 0 },
    { x: 0, y: 11.2, z: 0 },
    { x: -15, y: 6.5, z: 0 },
    { x: 15, y: 6.5, z: 0 },
  ],
  weaponSpawns: [
    { x: 0, y: 6.6, z: 0, weaponId: 'DIMENSION_RIFLE' },
    { x: 0, y: 10.8, z: 0, weaponId: 'RAILGUN' },
    { x: -19, y: 2.8, z: 0, weaponId: 'PORTAL_GUN' },
    { x: 19, y: 2.8, z: 0, weaponId: 'SNIPER' },
    { x: 0, y: 4.4, z: -4.8, weaponId: 'BOOMERANG_GUN' },
    { x: 0, y: 4.4, z: 4.8, weaponId: 'GRAPPLE_GUN' },
    { x: -16, y: 6.2, z: 0, weaponId: 'SHOTGUN' },
    { x: 16, y: 6.2, z: 0, weaponId: 'REVOLVER' },
  ],
};

export const MAP_DEFS: Record<MapId, MapDef> = {
  factory: FACTORY_DEF,
  paper_city: PAPER_CITY_DEF,
  fractured_space: FRACTURED_SPACE_DEF,
};

export const MAP_LIST: MapId[] = ['factory', 'paper_city', 'fractured_space'];

export function createMapInstance(mapId: MapId): {
  def: MapDef;
  boxes: MapBox[];
  portals: PortalNode[];
} {
  const def = MAP_DEFS[mapId] ?? FACTORY_DEF;
  return {
    def,
    boxes: cloneBoxes(def.boxes),
    portals: clonePortals(def.portals),
  };
}

export function updateMovingBoxes(boxes: MapBox[], elapsed: number, dt: number): void {
  for (const b of boxes) {
    if (b.destroyed) {
      b.respawnTimer = (b.respawnTimer ?? 0) - dt;
      if (b.respawnTimer <= 0) {
        b.destroyed = false;
        b.hp = b.maxHp ?? 35;
      }
      continue;
    }
    const prevX = b.x;
    const prevY = b.y;
    const prevZ = b.z;
    if (b.moveAmpX && b.moveSpeed) {
      b.x = (b.baseX ?? b.x) + Math.sin(elapsed * b.moveSpeed + (b.movePhase ?? 0)) * b.moveAmpX;
    }
    if (b.moveAmpY && b.moveSpeed) {
      b.y = (b.baseY ?? b.y) + Math.sin(elapsed * b.moveSpeed + (b.movePhase ?? 0)) * b.moveAmpY;
    }
    if (b.moveAmpZ && b.moveSpeed) {
      b.z = (b.baseZ ?? b.z) + Math.sin(elapsed * b.moveSpeed + (b.movePhase ?? 0)) * b.moveAmpZ;
    }
    b.vx = dt > 0 ? (b.x - prevX) / dt : 0;
    b.vy = dt > 0 ? (b.y - prevY) / dt : 0;
    b.vz = dt > 0 ? (b.z - prevZ) / dt : 0;
  }
}

/** Check if an axis-aligned player capsule box overlaps any solid box */
export function isPositionBlocked(
  x: number,
  y: number,
  z: number,
  radius: number,
  height: number,
  zHalf: number,
  boxes: MapBox[]
): boolean {
  const minX = x - radius;
  const maxX = x + radius;
  const minY = y + 0.05;
  const maxY = y + height - 0.05;
  const minZ = z - zHalf;
  const maxZ = z + zHalf;

  for (const b of boxes) {
    if (b.destroyed) continue;
    const bx0 = b.x - b.w * 0.5;
    const bx1 = b.x + b.w * 0.5;
    const by0 = b.y - b.h * 0.5;
    const by1 = b.y + b.h * 0.5;
    const bz0 = b.z - b.d * 0.5;
    const bz1 = b.z + b.d * 0.5;

    if (maxX > bx0 && minX < bx1 && maxY > by0 && minY < by1 && maxZ > bz0 && minZ < bz1) {
      return true;
    }
  }
  return false;
}

/** Guaranteed safe return onto the 2D plane (Z = 0), never buried inside a wall or floor */
export function findSafe2DReturnPos(
  x: number,
  y: number,
  boxes: MapBox[],
  radius: number = CONSTANTS.PLAYER_RADIUS,
  height: number = CONSTANTS.PLAYER_HEIGHT
): { x: number; y: number; z: number } {
  const targetZ = CONSTANTS.SAFE_2D_Z;
  const clampedX = Math.max(-CONSTANTS.WORLD_HALF_X + 2, Math.min(CONSTANTS.WORLD_HALF_X - 2, x));
  const clampedY = Math.max(0.05, Math.min(CONSTANTS.WORLD_MAX_Y - 2.5, y));

  if (!isPositionBlocked(clampedX, clampedY, targetZ, radius, height, 0.35, boxes)) {
    return { x: clampedX, y: clampedY, z: targetZ };
  }

  // Try stepping straight up (onto top of container/building) first if close
  for (let dy = 0.6; dy <= 10.5; dy += 0.6) {
    if (!isPositionBlocked(clampedX, clampedY + dy, targetZ, radius, height, 0.35, boxes)) {
      if (dy <= 5.2) return { x: clampedX, y: clampedY + dy, z: targetZ };
    }
  }

  // Spiral outward horizontally in X and slightly Y
  for (let dist = 0.7; dist <= 12; dist += 0.7) {
    for (const sign of [1, -1]) {
      const tx = Math.max(-CONSTANTS.WORLD_HALF_X + 2, Math.min(CONSTANTS.WORLD_HALF_X - 2, clampedX + sign * dist));
      if (!isPositionBlocked(tx, clampedY, targetZ, radius, height, 0.35, boxes)) {
        return { x: tx, y: clampedY, z: targetZ };
      }
      if (!isPositionBlocked(tx, clampedY + 1.0, targetZ, radius, height, 0.35, boxes)) {
        return { x: tx, y: clampedY + 1.0, z: targetZ };
      }
    }
  }

  // Last resort safe high drop above center
  return { x: 0, y: 12.0, z: targetZ };
}

/** Check if there is solid ground below (x, z) so 2D return doesn't immediately drop into void on fractured_space */
export function hasFloorBelow(x: number, y: number, z: number, boxes: MapBox[]): boolean {
  for (const b of boxes) {
    if (b.destroyed) continue;
    if (b.kind === 'wall' || b.kind === 'pillar' || b.kind === 'shifting_wall') continue;
    const withinX = Math.abs(x - b.x) <= b.w * 0.5 + 0.3;
    const withinZ = Math.abs(z - b.z) <= b.d * 0.5 + 0.3;
    const topY = b.y + b.h * 0.5;
    if (withinX && withinZ && topY <= y + 0.25) return true;
  }
  return false;
}
