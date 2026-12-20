import { AsteroidMaterial, AsteroidState, Vec2 } from './types';
import { PHYSICS_V13_CONFIG } from './config';
import { MATERIALS } from './materials';

export function vecLen(x: number, y: number): number {
  return Math.hypot(x, y);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len < 1e-8) return { x: 0, y: -1 };
  return { x: x / len, y: y / len };
}

export function dot(ax: number, ay: number, bx: number, by: number): number {
  return ax * bx + ay * by;
}

export function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function normalizeAngle(a: number): number {
  let res = a;
  while (res > Math.PI) res -= Math.PI * 2;
  while (res < -Math.PI) res += Math.PI * 2;
  return res;
}

/** Reflect velocity vector (vx, vy) across unit normal (nx, ny). */
export function reflectVector(vx: number, vy: number, nx: number, ny: number): Vec2 {
  const d = vx * nx + vy * ny;
  return { x: vx - 2 * d * nx, y: vy - 2 * d * ny };
}

/** Moment of inertia of a 2D polygon around its local origin given total mass. */
export function computePolygonInertia(verts: Vec2[], mass: number): number {
  const n = verts.length;
  if (n < 3) return Math.max(100, mass * 400);
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const p1 = verts[i];
    const p2 = verts[(i + 1) % n];
    const cr = Math.abs(p1.x * p2.y - p2.x * p1.y);
    const term =
      p1.x * p1.x +
      p1.y * p1.y +
      p1.x * p2.x +
      p1.y * p2.y +
      p2.x * p2.x +
      p2.y * p2.y;
    num += cr * term;
    den += cr;
  }
  if (den < 1e-6) return Math.max(200, mass * 600);
  return Math.max(250, (mass * num) / (6 * den));
}

/**
 * Apply a physical linear impulse (ix, iy) at world point (worldX, worldY) to an asteroid.
 * Updates both linear velocity and angular velocity via torque tau = r x J, dOmega = tau / I.
 * Center hits produce mostly linear motion; edge/tangential hits produce spin.
 */
export function applyImpulseAtPoint(
  ast: AsteroidState,
  ix: number,
  iy: number,
  worldX: number,
  worldY: number,
  opts: { maxSpeed?: number; maxOmega?: number; torqueScale?: number } = {}
): void {
  if (ast.frozen || ast.kind === 'unbreakable') return;
  const mass = Math.max(0.4, ast.mass ?? Math.max(1, (ast.radius * ast.radius) / 1600));
  const inertia =
    ast.inertia && ast.inertia > 0
      ? ast.inertia
      : computePolygonInertia(ast.localVertices, mass);
  ast.inertia = inertia;

  // Linear impulse
  ast.vx += ix / mass;
  ast.vy += iy / mass;

  // Angular impulse (torque)
  const rx = worldX - ast.x;
  const ry = worldY - ast.y;
  const tau = rx * iy - ry * ix;
  const torqueScale = opts.torqueScale ?? PHYSICS_V13_CONFIG.maxTorqueImpulseScale;
  ast.omega += (tau * torqueScale) / inertia;

  // Safe caps to prevent runaway physics
  const maxSpd = opts.maxSpeed ?? ast.maxSpeed ?? PHYSICS_V13_CONFIG.maxAsteroidSpeed;
  const spd = Math.hypot(ast.vx, ast.vy);
  if (spd > maxSpd && spd > 0) {
    ast.vx = (ast.vx / spd) * maxSpd;
    ast.vy = (ast.vy / spd) * maxSpd;
  }
  const maxW = opts.maxOmega ?? PHYSICS_V13_CONFIG.maxAsteroidOmega;
  if (ast.omega > maxW) ast.omega = maxW;
  else if (ast.omega < -maxW) ast.omega = -maxW;
}

/**
 * Signed area of a polygon.
 * Positive in standard math coords (Y up), meaning CCW.
 * In screen coords (Y down), positive signed area corresponds to CW visually;
 * what matters for outward normal is consistent winding:
 * If sum(x_i*y_{i+1} - x_{i+1}*y_i) > 0, then right-hand normal of (dx,dy) is (dy, -dx) pointing outward.
 */
export function signedArea(verts: Vec2[]): number {
  let sum = 0;
  const n = verts.length;
  for (let i = 0; i < n; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % n];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum * 0.5;
}

/** Ensure polygon winding yields positive signedArea so edge normal (dy, -dx) points strictly OUTWARD. */
export function ensureConsistentWinding(verts: Vec2[]): Vec2[] {
  const copy = verts.map((v) => ({ x: v.x, y: v.y }));
  if (signedArea(copy) < 0) {
    copy.reverse();
  }
  return copy;
}

export function computeBoundingRadius(verts: Vec2[]): number {
  let maxR = 0;
  for (let i = 0; i < verts.length; i++) {
    const r = Math.hypot(verts[i].x, verts[i].y);
    if (r > maxR) maxR = r;
  }
  return maxR;
}

export function createRegularPolygon(sides: number, radius: number, phaseOffset = 0): Vec2[] {
  const verts: Vec2[] = [];
  for (let i = 0; i < sides; i++) {
    const a = phaseOffset + (i / sides) * Math.PI * 2;
    verts.push({
      x: Math.cos(a) * radius,
      y: Math.sin(a) * radius,
    });
  }
  return ensureConsistentWinding(verts);
}

export function createIrregularPolygon(
  sides: number,
  baseRadius: number,
  jitter: number,
  seed: number,
  stretchX = 1,
  stretchY = 1
): Vec2[] {
  const verts: Vec2[] = [];
  let s = seed >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 + (rand() - 0.5) * (0.35 / sides);
    const r = baseRadius * (1 + (rand() - 0.5) * 2 * jitter);
    verts.push({
      x: Math.cos(a) * r * stretchX,
      y: Math.sin(a) * r * stretchY,
    });
  }
  return ensureConsistentWinding(verts);
}

export function localToWorld(ast: AsteroidState, lv: Vec2): Vec2 {
  const c = Math.cos(ast.angle);
  const s = Math.sin(ast.angle);
  return {
    x: ast.x + lv.x * c - lv.y * s,
    y: ast.y + lv.x * s + lv.y * c,
  };
}

export function worldToLocal(ast: AsteroidState, wx: number, wy: number): Vec2 {
  const dx = wx - ast.x;
  const dy = wy - ast.y;
  const c = Math.cos(-ast.angle);
  const s = Math.sin(-ast.angle);
  return {
    x: dx * c - dy * s,
    y: dx * s + dy * c,
  };
}

export function getWorldVertices(ast: AsteroidState): Vec2[] {
  const c = Math.cos(ast.angle);
  const s = Math.sin(ast.angle);
  const out: Vec2[] = new Array(ast.localVertices.length);
  for (let i = 0; i < ast.localVertices.length; i++) {
    const lv = ast.localVertices[i];
    out[i] = {
      x: ast.x + lv.x * c - lv.y * s,
      y: ast.y + lv.x * s + lv.y * c,
    };
  }
  return out;
}

/**
 * Compute lightweight 2D shadow quad cast by an asteroid away from a star light source.
 * Returns 4 vertices [silhouetteA, silhouetteB, farB, farA], or null if star is inside asteroid.
 */
export function computeShadowPolygon(
  ast: AsteroidState,
  starX: number,
  starY: number,
  shadowLen = 1400
): Vec2[] | null {
  const dx = ast.x - starX;
  const dy = ast.y - starY;
  const dist = Math.hypot(dx, dy);
  if (dist < ast.radius * 0.85) return null;

  const verts = getWorldVertices(ast);
  const toAstX = dx / dist;
  const toAstY = dy / dist;
  const perpX = -toAstY;
  const perpY = toAstX;

  let minProj = Infinity;
  let maxProj = -Infinity;
  let minV = verts[0];
  let maxV = verts[0];

  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    const p = (v.x - ast.x) * perpX + (v.y - ast.y) * perpY;
    if (p < minProj) {
      minProj = p;
      minV = v;
    }
    if (p > maxProj) {
      maxProj = p;
      maxV = v;
    }
  }

  const dir1 = normalize(minV.x - starX, minV.y - starY);
  const dir2 = normalize(maxV.x - starX, maxV.y - starY);
  return [
    minV,
    maxV,
    { x: maxV.x + dir2.x * shadowLen, y: maxV.y + dir2.y * shadowLen },
    { x: minV.x + dir1.x * shadowLen, y: minV.y + dir1.y * shadowLen },
  ];
}

/** Check if a world point lies inside the hollow cavity entrance corridor or cavity itself. */
export function isPointInHollowEntrance(ast: AsteroidState, wx: number, wy: number): boolean {
  if (!ast.isHollow || !ast.innerRadius) return false;
  const dx = wx - ast.x;
  const dy = wy - ast.y;
  const dist = Math.hypot(dx, dy);
  if (dist < ast.innerRadius + 8) return true;
  if (dist > ast.radius + 36) return false;
  const localAng = Math.atan2(dy, dx) - ast.angle;
  const angles = ast.hollowEntranceAngles ?? [0, Math.PI];
  for (const ea of angles) {
    const diff = Math.abs(normalizeAngle(localAng - ea));
    if (diff < 0.34) return true;
  }
  return false;
}

/** Exact inner wall precision normal (pointing strictly inward toward the hollow center). */
export function getHollowInnerEdgeInfo(
  ast: AsteroidState,
  wx: number,
  wy: number
): { nx: number; ny: number; wallX: number; wallY: number; edgeIndex: number; distToWall: number } | null {
  if (!ast.isHollow || !ast.innerRadius) return null;
  const n = ast.localVertices.length;
  const scale = ast.innerRadius / Math.max(1, ast.radius);
  const c = Math.cos(ast.angle);
  const s = Math.sin(ast.angle);
  let bestDist = Infinity;
  let best = { nx: 0, ny: -1, wallX: wx, wallY: wy, edgeIndex: 0, distToWall: Infinity };

  for (let i = 0; i < n; i++) {
    const aL = ast.localVertices[i];
    const bL = ast.localVertices[(i + 1) % n];
    const ax = ast.x + (aL.x * c - aL.y * s) * scale;
    const ay = ast.y + (aL.x * s + aL.y * c) * scale;
    const bx = ast.x + (bL.x * c - bL.y * s) * scale;
    const by = ast.y + (bL.x * s + bL.y * c) * scale;
    const cp = closestPointOnSegment(wx, wy, ax, ay, bx, by);
    const d = Math.sqrt(cp.distSq);
    if (d < bestDist) {
      bestDist = d;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len;
      const ty = dy / len;
      // Outward normal is (ty, -tx), so inward cavity normal is (-ty, tx)
      best = { nx: -ty, ny: tx, wallX: cp.x, wallY: cp.y, edgeIndex: i, distToWall: d };
    }
  }
  return best;
}

export interface EdgeInfo {
  index: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  tx: number; // unit tangent (a -> b)
  ty: number;
  nx: number; // unit outward normal
  ny: number;
  length: number;
}

export function getEdgeWorld(ast: AsteroidState, edgeIndex: number): EdgeInfo {
  const n = ast.localVertices.length;
  const idx = ((edgeIndex % n) + n) % n;
  const aLocal = ast.localVertices[idx];
  const bLocal = ast.localVertices[(idx + 1) % n];

  const c = Math.cos(ast.angle);
  const s = Math.sin(ast.angle);

  const ax = ast.x + aLocal.x * c - aLocal.y * s;
  const ay = ast.y + aLocal.x * s + aLocal.y * c;
  const bx = ast.x + bLocal.x * c - bLocal.y * s;
  const by = ast.y + bLocal.x * s + bLocal.y * c;

  const dx = bx - ax;
  const dy = by - ay;
  const length = Math.hypot(dx, dy) || 1;
  const tx = dx / length;
  const ty = dy / length;
  // Positive signed area winding => outward normal is (ty, -tx)
  const nx = ty;
  const ny = -tx;

  return { index: idx, ax, ay, bx, by, tx, ty, nx, ny, length };
}

/** Exact velocity of a point attached to a moving & rotating asteroid. */
export function getAsteroidSurfaceVelocity(ast: AsteroidState, wx: number, wy: number): Vec2 {
  const rx = wx - ast.x;
  const ry = wy - ast.y;
  return {
    x: ast.vx - ast.omega * ry,
    y: ast.vy + ast.omega * rx,
  };
}

/** Closest point on segment AB to point P */
export function closestPointOnSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): { x: number; y: number; distAlong: number; t: number; distSq: number } {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-8) {
    const dx = px - ax;
    const dy = py - ay;
    return { x: ax, y: ay, distAlong: 0, t: 0, distSq: dx * dx + dy * dy };
  }
  const len = Math.sqrt(lenSq);
  const t = clamp(((px - ax) * abx + (py - ay) * aby) / lenSq, 0, 1);
  const cx = ax + abx * t;
  const cy = ay + aby * t;
  const dx = px - cx;
  const dy = py - cy;
  return { x: cx, y: cy, distAlong: t * len, t, distSq: dx * dx + dy * dy };
}

/** Winding/raycast point-in-polygon check (works for convex AND concave polygons). */
export function pointInPolygon(px: number, py: number, verts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x;
    const yi = verts[i].y;
    const xj = verts[j].x;
    const yj = verts[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export interface ClosestEdgeResult {
  asteroid: AsteroidState;
  edge: EdgeInfo;
  closestX: number;
  closestY: number;
  distAlong: number;
  dist: number;
  inside: boolean;
}

/**
 * Find the exact closest polygon edge across all asteroids within maxDist.
 * Zero normal averaging: returns the exact edge geometry and exact outward normal.
 */
export function findClosestPolygonEdge(
  px: number,
  py: number,
  asteroids: AsteroidState[],
  maxDist: number,
  excludeAsteroidId?: string | null
): ClosestEdgeResult | null {
  let best: ClosestEdgeResult | null = null;
  let bestScore = maxDist;

  for (let i = 0; i < asteroids.length; i++) {
    const ast = asteroids[i];
    if (excludeAsteroidId && ast.id === excludeAsteroidId) continue;

    const dxAst = px - ast.x;
    const dyAst = py - ast.y;
    if (dxAst * dxAst + dyAst * dyAst > (ast.radius + maxDist + 40) ** 2) continue;

    // Skip solid-eject check if player is inside a hollow asteroid cavity
    if (ast.isHollow && isPointInHollowEntrance(ast, px, py)) continue;

    const verts = getWorldVertices(ast);
    const inside = pointInPolygon(px, py, verts);

    for (let e = 0; e < verts.length; e++) {
      const a = verts[e];
      const b = verts[(e + 1) % verts.length];
      const cp = closestPointOnSegment(px, py, a.x, a.y, b.x, b.y);
      const d = Math.sqrt(cp.distSq);
      const score = inside ? -d : d; // prioritize ejecting if inside

      const edgeInfo = getEdgeWorld(ast, e);
      // Ignore backfaces when outside unless very close
      const toPlayerDot = (px - cp.x) * edgeInfo.nx + (py - cp.y) * edgeInfo.ny;
      if (!inside && toPlayerDot < -2 && d > 12) continue;

      if (inside) {
        // Choose closest edge to escape
        if (!best || !best.inside || d < best.dist) {
          best = {
            asteroid: ast,
            edge: edgeInfo,
            closestX: cp.x,
            closestY: cp.y,
            distAlong: cp.distAlong,
            dist: d,
            inside: true,
          };
          bestScore = 0;
        }
      } else if (!best?.inside && score < bestScore) {
        bestScore = score;
        best = {
          asteroid: ast,
          edge: edgeInfo,
          closestX: cp.x,
          closestY: cp.y,
          distAlong: cp.distAlong,
          dist: d,
          inside: false,
        };
      }
    }
  }

  return best;
}

/** Resolve a circle (x, y, radius) against all polygon asteroids. Returns push-out + hit normal if colliding. */
export function resolveCircleVsAsteroids(
  x: number,
  y: number,
  radius: number,
  asteroids: AsteroidState[]
): {
  x: number;
  y: number;
  hit: boolean;
  asteroid: AsteroidState | null;
  edge: EdgeInfo | null;
  nx: number;
  ny: number;
  distAlong: number;
  innerWall?: boolean;
} {
  let outX = x;
  let outY = y;
  let hit = false;
  let hitAst: AsteroidState | null = null;
  let hitEdge: EdgeInfo | null = null;
  let hitNx = 0;
  let hitNy = -1;
  let hitDistAlong = 0;
  let hitInnerWall = false;

  for (let i = 0; i < asteroids.length; i++) {
    const ast = asteroids[i];
    const dcx = outX - ast.x;
    const dcy = outY - ast.y;
    if (dcx * dcx + dcy * dcy > (ast.radius + radius + 16) ** 2) continue;

    // Hollow asteroid interior: allow free movement inside cavity and collide against inner wall
    if (ast.isHollow && ast.innerRadius && isPointInHollowEntrance(ast, outX, outY)) {
      const distCenter = Math.hypot(dcx, dcy);
      if (distCenter < ast.innerRadius - 2) {
        if (distCenter + radius > ast.innerRadius) {
          const inner = getHollowInnerEdgeInfo(ast, outX, outY);
          if (inner) {
            const push = distCenter + radius - ast.innerRadius;
            outX += inner.nx * push;
            outY += inner.ny * push;
            hit = true;
            hitAst = ast;
            hitNx = inner.nx;
            hitNy = inner.ny;
            hitInnerWall = true;
          }
        }
        continue;
      }
      // In entrance corridor -> pass through smoothly
      continue;
    }

    const verts = getWorldVertices(ast);
    const inside = pointInPolygon(outX, outY, verts);

    let minEdgeDist = Infinity;
    let bestEdgeIdx = 0;
    let bestCp = { x: outX, y: outY, distAlong: 0 };

    for (let e = 0; e < verts.length; e++) {
      const a = verts[e];
      const b = verts[(e + 1) % verts.length];
      const cp = closestPointOnSegment(outX, outY, a.x, a.y, b.x, b.y);
      const d = Math.sqrt(cp.distSq);
      if (d < minEdgeDist) {
        minEdgeDist = d;
        bestEdgeIdx = e;
        bestCp = { x: cp.x, y: cp.y, distAlong: cp.distAlong };
      }
    }

    if (inside || minEdgeDist < radius) {
      const edge = getEdgeWorld(ast, bestEdgeIdx);
      let nx = edge.nx;
      let ny = edge.ny;
      if (!inside && minEdgeDist > 1e-4) {
        // Use exact outward normal unless deep corner pinch
        const vx = outX - bestCp.x;
        const vy = outY - bestCp.y;
        const dCheck = vx * edge.nx + vy * edge.ny;
        if (dCheck < 0) {
          nx = vx / minEdgeDist;
          ny = vy / minEdgeDist;
        }
      }
      const pushDist = inside ? minEdgeDist + radius + 1 : radius - minEdgeDist;
      outX += nx * pushDist;
      outY += ny * pushDist;
      hit = true;
      hitAst = ast;
      hitEdge = edge;
      hitNx = edge.nx;
      hitNy = edge.ny;
      hitDistAlong = bestCp.distAlong;
      hitInnerWall = false;
    }
  }

  return {
    x: outX,
    y: outY,
    hit,
    asteroid: hitAst,
    edge: hitEdge,
    nx: hitNx,
    ny: hitNy,
    distAlong: hitDistAlong,
    innerWall: hitInnerWall,
  };
}

/** Ray-segment intersection for multi-directional surface raycasting. */
export function raycastAsteroids(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  asteroids: AsteroidState[],
  excludeAsteroidId?: string | null
): { asteroid: AsteroidState; edge: EdgeInfo; x: number; y: number; dist: number; distAlong: number } | null {
  let closest: {
    asteroid: AsteroidState;
    edge: EdgeInfo;
    x: number;
    y: number;
    dist: number;
    distAlong: number;
  } | null = null;
  let bestT = maxDist;

  for (let i = 0; i < asteroids.length; i++) {
    const ast = asteroids[i];
    if (excludeAsteroidId && ast.id === excludeAsteroidId) continue;

    // Quick bounding circle rejection
    const fx = ast.x - ox;
    const fy = ast.y - oy;
    const proj = fx * dx + fy * dy;
    if (proj < -ast.radius || proj > bestT + ast.radius) continue;

    const verts = getWorldVertices(ast);
    for (let e = 0; e < verts.length; e++) {
      const a = verts[e];
      const b = verts[(e + 1) % verts.length];
      const sx = b.x - a.x;
      const sy = b.y - a.y;
      const denom = dx * sy - dy * sx;
      if (Math.abs(denom) < 1e-7) continue;

      const t = ((a.x - ox) * sy - (a.y - oy) * sx) / denom;
      const u = ((a.x - ox) * dy - (a.y - oy) * dx) / denom;

      if (t >= 0 && t < bestT && u >= 0 && u <= 1) {
        const edge = getEdgeWorld(ast, e);
        // Only hit outward-facing edges
        if (dx * edge.nx + dy * edge.ny > 0.15) continue;
        bestT = t;
        closest = {
          asteroid: ast,
          edge,
          x: ox + dx * t,
          y: oy + dy * t,
          dist: t,
          distAlong: u * edge.length,
        };
      }
    }
  }

  return closest;
}

/** Multi-ray probe around a player's body to detect nearby asteroid edges across 360 degrees. */
export function probeSurfacesMultiRay(
  px: number,
  py: number,
  currentNormalX: number,
  currentNormalY: number,
  moveDirX: number,
  moveDirY: number,
  maxDist: number,
  asteroids: AsteroidState[],
  excludeAsteroidId?: string | null
) {
  const dirs: Vec2[] = [
    { x: -currentNormalX, y: -currentNormalY }, // straight down toward current feet
    { x: moveDirX, y: moveDirY }, // toward movement
    { x: -currentNormalX + moveDirX * 0.5, y: -currentNormalY + moveDirY * 0.5 },
    { x: -currentNormalX - moveDirX * 0.5, y: -currentNormalY - moveDirY * 0.5 },
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    dirs.push({ x: Math.cos(a), y: Math.sin(a) });
  }

  let best: ReturnType<typeof raycastAsteroids> = null;
  let bestDist = maxDist;

  for (let i = 0; i < dirs.length; i++) {
    const d = normalize(dirs[i].x, dirs[i].y);
    const hit = raycastAsteroids(px, py, d.x, d.y, bestDist, asteroids, excludeAsteroidId);
    if (hit && hit.dist < bestDist) {
      bestDist = hit.dist;
      best = hit;
    }
  }
  return best;
}

/** Compute polygon centroid and positive area. */
export function polygonCentroidAndArea(verts: Vec2[]): { cx: number; cy: number; area: number } {
  const n = verts.length;
  if (n < 3) return { cx: 0, cy: 0, area: 0 };
  let a2 = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n; i++) {
    const p = verts[i];
    const q = verts[(i + 1) % n];
    const cr = p.x * q.y - q.x * p.y;
    a2 += cr;
    cx += (p.x + q.x) * cr;
    cy += (p.y + q.y) * cr;
  }
  if (Math.abs(a2) < 1e-6) {
    const avgX = verts.reduce((s, v) => s + v.x, 0) / n;
    const avgY = verts.reduce((s, v) => s + v.y, 0) / n;
    return { cx: avgX, cy: avgY, area: 0 };
  }
  return { cx: cx / (3 * a2), cy: cy / (3 * a2), area: Math.abs(a2) * 0.5 };
}

/** Sutherland–Hodgman clip polygon against half-plane dot(p - origin, normal) <= 0. */
function clipPolygonHalfPlane(
  verts: Vec2[],
  ox: number,
  oy: number,
  nx: number,
  ny: number
): Vec2[] {
  const out: Vec2[] = [];
  const n = verts.length;
  if (n === 0) return out;
  for (let i = 0; i < n; i++) {
    const curr = verts[i];
    const prev = verts[(i + n - 1) % n];
    const dCurr = (curr.x - ox) * nx + (curr.y - oy) * ny;
    const dPrev = (prev.x - ox) * nx + (prev.y - oy) * ny;
    const currIn = dCurr <= 0;
    const prevIn = dPrev <= 0;
    if (currIn) {
      if (!prevIn) {
        const denom = dPrev - dCurr;
        const t = Math.abs(denom) > 1e-8 ? dPrev / denom : 0;
        out.push({ x: prev.x + (curr.x - prev.x) * t, y: prev.y + (curr.y - prev.y) * t });
      }
      out.push(curr);
    } else if (prevIn) {
      const denom = dPrev - dCurr;
      const t = Math.abs(denom) > 1e-8 ? dPrev / denom : 0;
      out.push({ x: prev.x + (curr.x - prev.x) * t, y: prev.y + (curr.y - prev.y) * t });
    }
  }
  return out;
}

/** Remove nearly duplicate consecutive vertices to keep shard colliders crisp & stable. */
function simplifyTinyEdges(verts: Vec2[], minLen = 3): Vec2[] {
  if (verts.length <= 3) return verts;
  const out: Vec2[] = [];
  for (let i = 0; i < verts.length; i++) {
    const v = verts[i];
    const prev = out[out.length - 1];
    if (!prev || Math.hypot(v.x - prev.x, v.y - prev.y) >= minLen) {
      out.push(v);
    }
  }
  if (out.length > 3 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) < minLen) {
    out.pop();
  }
  return out;
}

/**
 * Exact polygon-vs-polygon broad/mid-phase contact solver tailored for meteors smashing into planets.
 * Checks vertex penetration of each rock against the other's polygon edges so collisions match the rendered shape.
 */
export function resolveAsteroidVsAsteroid(
  a: AsteroidState,
  b: AsteroidState
): { hit: boolean; nx: number; ny: number; depth: number; contactX: number; contactY: number } | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const maxR = a.radius + b.radius;
  if (distSq > maxR * maxR) return null;

  const vertsA = getWorldVertices(a);
  const vertsB = getWorldVertices(b);

  let hit = false;
  let bestDepth = 0;
  let bestNx = 0;
  let bestNy = 0;
  let contactX = (a.x + b.x) * 0.5;
  let contactY = (a.y + b.y) * 0.5;

  // Test vertices of A inside polygon B
  for (let i = 0; i < vertsA.length; i++) {
    const v = vertsA[i];
    if (!pointInPolygon(v.x, v.y, vertsB)) continue;
    let minD = Infinity;
    let edgeIdx = 0;
    for (let e = 0; e < vertsB.length; e++) {
      const p1 = vertsB[e];
      const p2 = vertsB[(e + 1) % vertsB.length];
      const cp = closestPointOnSegment(v.x, v.y, p1.x, p1.y, p2.x, p2.y);
      const d = Math.sqrt(cp.distSq);
      if (d < minD) {
        minD = d;
        edgeIdx = e;
      }
    }
    if (minD > bestDepth) {
      const edge = getEdgeWorld(b, edgeIdx);
      bestDepth = minD;
      // Normal points from A -> B
      bestNx = -edge.nx;
      bestNy = -edge.ny;
      contactX = v.x;
      contactY = v.y;
      hit = true;
    }
  }

  // Test vertices of B inside polygon A
  for (let i = 0; i < vertsB.length; i++) {
    const v = vertsB[i];
    if (!pointInPolygon(v.x, v.y, vertsA)) continue;
    let minD = Infinity;
    let edgeIdx = 0;
    for (let e = 0; e < vertsA.length; e++) {
      const p1 = vertsA[e];
      const p2 = vertsA[(e + 1) % vertsA.length];
      const cp = closestPointOnSegment(v.x, v.y, p1.x, p1.y, p2.x, p2.y);
      const d = Math.sqrt(cp.distSq);
      if (d < minD) {
        minD = d;
        edgeIdx = e;
      }
    }
    if (minD > bestDepth) {
      const edge = getEdgeWorld(a, edgeIdx);
      bestDepth = minD;
      // Normal points from A -> B
      bestNx = edge.nx;
      bestNy = edge.ny;
      contactX = v.x;
      contactY = v.y;
      hit = true;
    }
  }

  // Fallback check if one small rock's center slips deep inside a huge rock
  if (!hit && distSq < Math.pow((a.radius + b.radius) * 0.58, 2)) {
    const dist = Math.sqrt(distSq) || 1;
    bestNx = dx / dist;
    bestNy = dy / dist;
    bestDepth = Math.max(4, (a.radius + b.radius) * 0.62 - dist);
    hit = true;
  }

  if (!hit) return null;
  return { hit: true, nx: bestNx, ny: bestNy, depth: bestDepth, contactX, contactY };
}

/** Deterministic half-plane Voronoi-style polygon splitter matching exact parent silhouette. */
export function splitAsteroidIntoFragments(
  ast: AsteroidState,
  nextIdFn: () => string,
  opts: {
    extraCount?: number;
    maxSplitDepth?: number;
    minAttachableRadius?: number;
    minVisualOnlyRadius?: number;
    smallFragTtl?: number;
    smallFragThreshold?: number;
    biasDir?: Vec2;
  } = {}
): AsteroidState[] {
  const depth = ast.splitDepth ?? 0;
  const maxDepth = opts.maxSplitDepth ?? 2;
  if (depth >= maxDepth) return [];

  const baseVerts = ensureConsistentWinding(ast.localVertices);
  if (baseVerts.length < 3) return [];

  const parentStats = polygonCentroidAndArea(baseVerts);
  const parentArea = Math.max(100, parentStats.area);
  const parentMass = ast.mass ?? Math.max(1, parentArea / 1800);

  // Determine target shard count by asteroid radius
  let targetMin = 2;
  let targetMax = 3;
  if (ast.radius >= 170) {
    targetMin = 5;
    targetMax = 10;
  } else if (ast.radius >= 110) {
    targetMin = 4;
    targetMax = 7;
  } else if (ast.radius >= 68) {
    targetMin = 3;
    targetMax = 5;
  }
  const fragileBonus = ast.kind === 'fragile' ? 2 : 0;
  const extra = opts.extraCount ?? 0;

  let s = (ast.craterSeed + depth * 131 + 17) >>> 0;
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  const count = Math.min(10, Math.max(2, targetMin + Math.floor(rand() * (targetMax - targetMin + 1)) + fragileBonus + extra));

  // Generate Voronoi sites inside parent bounding box (deterministic!)
  const sites: Vec2[] = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (rand() - 0.5) * (1.2 / count);
    const rr = ast.radius * (0.28 + rand() * 0.34);
    sites.push({ x: Math.cos(ang) * rr, y: Math.sin(ang) * rr });
  }

  const minAttachR = opts.minAttachableRadius ?? 22;
  const minVisualR = opts.minVisualOnlyRadius ?? 14;
  const smallTtl = opts.smallFragTtl ?? 20;
  const smallThreshold = opts.smallFragThreshold ?? 44;

  const fragments: AsteroidState[] = [];
  const cosA = Math.cos(ast.angle);
  const sinA = Math.sin(ast.angle);
  const parentMat: AsteroidMaterial = ast.material ?? (ast.kind === 'ice' ? 'ice' : 'rock');

  for (let i = 0; i < sites.length; i++) {
    let cell = baseVerts.map((v) => ({ x: v.x, y: v.y }));
    const si = sites[i];
    // Intersect with Voronoi half-planes of every other site
    for (let j = 0; j < sites.length; j++) {
      if (i === j) continue;
      const sj = sites[j];
      const mx = (si.x + sj.x) * 0.5;
      const my = (si.y + sj.y) * 0.5;
      const nx = sj.x - si.x;
      const ny = sj.y - si.y;
      cell = clipPolygonHalfPlane(cell, mx, my, nx, ny);
      if (cell.length < 3) break;
    }

    cell = simplifyTinyEdges(cell, 3.5);
    if (cell.length < 3) continue;

    const info = polygonCentroidAndArea(cell);
    if (info.area < 120) continue;

    const localCentered = ensureConsistentWinding(
      cell.map((v) => ({ x: v.x - info.cx, y: v.y - info.cy }))
    );
    const fragRadius = computeBoundingRadius(localCentered);
    if (fragRadius < minVisualR) continue;

    // Transform centroid offset to world coordinates
    const rx = info.cx * cosA - info.cy * sinA;
    const ry = info.cx * sinA + info.cy * cosA;
    const fx = ast.x + rx;
    const fy = ast.y + ry;

    // Reveal inner/core material on central shards when parent splits
    const distFromCenterRatio = Math.hypot(info.cx, info.cy) / Math.max(1, ast.radius);
    let fragMat: AsteroidMaterial = parentMat;
    if (ast.coreMaterial && distFromCenterRatio < 0.36) {
      fragMat = ast.coreMaterial;
    } else if (ast.innerMaterial && distFromCenterRatio < 0.62) {
      fragMat = ast.innerMaterial;
    }
    const matProps = MATERIALS[fragMat];

    const massRatio = Math.max(0.05, Math.min(0.85, info.area / parentArea));
    const fragMass = Math.max(0.4, parentMass * massRatio * (matProps.density / Math.max(0.3, MATERIALS[parentMat].density)));
    const outDir = normalize(rx, ry);
    // Modest, clamped separation impulse so shards don't explosively teleport
    const sepSpeed = 38 + Math.min(55, (1 - massRatio) * 65);
    const biasX = opts.biasDir ? opts.biasDir.x * 165 : 0;
    const biasY = opts.biasDir ? opts.biasDir.y * 165 : 0;

    // Inherit linear velocity + tangential rotational velocity (omega x r)
    let vx = ast.vx - ast.omega * ry + outDir.x * sepSpeed + biasX;
    let vy = ast.vy + ast.omega * rx + outDir.y * sepSpeed + biasY;
    const spd = Math.hypot(vx, vy);
    const maxFragSpd = 760;
    if (spd > maxFragSpd) {
      vx = (vx / spd) * maxFragSpd;
      vy = (vy / spd) * maxFragSpd;
    }

    const fragMaxHp = Math.max(32, Math.round((ast.maxHp || 100) * massRatio * 0.85));
    const isSmall = fragRadius < smallThreshold;
    const attachable = fragRadius >= minAttachR;
    const fragKind =
      fragMat === 'ice'
        ? 'ice'
        : fragMat === 'crystal'
          ? 'crystal'
          : fragMat === 'uranium'
            ? 'uranium'
            : fragMat === 'antigravity'
              ? 'antigravity'
              : fragMat === 'dark_matter'
                ? 'dark_matter'
                : 'destructible';

    fragments.push({
      id: nextIdFn(),
      kind: fragKind,
      x: fx,
      y: fy,
      vx,
      vy,
      angle: ast.angle,
      omega: Math.max(-4.5, Math.min(4.5, ast.omega + (rand() - 0.5) * 1.4)),
      localVertices: localCentered,
      radius: fragRadius,
      baseX: fx,
      baseY: fy,
      moveAmpX: 0,
      moveAmpY: 0,
      moveSpeed: 0,
      movePhase: 0,
      hp: fragMaxHp,
      maxHp: fragMaxHp,
      color: fragMat === parentMat ? ast.color : matProps.color,
      rimColor: fragMat === parentMat ? ast.rimColor : matProps.rimColor,
      craterSeed: ast.craterSeed + i * 73 + 11,
      isFragment: true,
      mass: fragMass,
      inertia: computePolygonInertia(localCentered, fragMass),
      friction: matProps.friction,
      restitution: matProps.restitution,
      material: fragMat,
      innerMaterial: ast.coreMaterial && fragMat !== ast.coreMaterial ? ast.coreMaterial : undefined,
      splitDepth: depth + 1,
      maxSpeed: 980,
      damageScale: 1,
      breakable: depth + 1 < maxDepth,
      attachable,
      orbitable: fragRadius >= 52,
      knockable: true,
      launchedById: ast.launchedById ?? null,
      launchTimer: ast.launchTimer ? Math.min(ast.launchTimer, 6.0) : 0,
      launchGrace: 0.2,
      ttl: isSmall ? smallTtl : undefined,
      originalAttackerId: ast.originalAttackerId ?? ast.launchedById ?? null,
      chainCount: (ast.chainCount ?? 0) + 1,
      chainPath: [...(ast.chainPath ?? []), 'split'],
      lastWeaponId: ast.lastWeaponId,
      attackOriginX: ast.attackOriginX,
      attackOriginY: ast.attackOriginY,
      lastAttachedPlayerId: ast.lastAttachedPlayerId ?? null,
      lastAttachedAt: ast.lastAttachedAt ?? 0,
      fieldRadius:
        fragMat === 'antigravity' || fragMat === 'dark_matter'
          ? Math.max(95, fragRadius * 2.4)
          : undefined,
    });
  }
  return fragments;
}
