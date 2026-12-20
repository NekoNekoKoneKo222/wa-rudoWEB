import Matter from 'matter-js';
import { getWorldVertices } from './geometry';
import { AsteroidState, PlayerState } from './types';

export interface RagdollLimb {
  name: string;
  body: Matter.Body;
  w: number;
  h: number;
  color: string;
}

export interface ActiveRagdoll {
  playerId: string;
  color: string;
  limbs: RagdollLimb[];
  constraints: Matter.Constraint[];
  composite: Matter.Composite;
  ttl: number;
}

/**
 * Real Matter.js articulated 10-part ragdoll simulator running on the client.
 * Parts: head, torso, upperArmL, forearmL, upperArmR, forearmR, thighL, shinL, thighR, shinR.
 * Zero gravity in space! Synced softly to authoritative torso state so limbs never fly apart.
 */
export class RagdollManager {
  private engine: Matter.Engine;
  private active = new Map<string, ActiveRagdoll>();
  private asteroidBodies = new Map<string, Matter.Body>();
  private maxRagdolls = 6;

  constructor() {
    this.engine = Matter.Engine.create({
      gravity: { x: 0, y: 0, scale: 0 },
    });
  }

  public setMaxRagdolls(n: number) {
    this.maxRagdolls = Math.max(1, Math.min(8, n));
  }

  public syncAsteroids(asteroids: AsteroidState[]) {
    const aliveIds = new Set(asteroids.map((a) => a.id));
    for (const [id, body] of this.asteroidBodies.entries()) {
      if (!aliveIds.has(id)) {
        Matter.Composite.remove(this.engine.world, body);
        this.asteroidBodies.delete(id);
      }
    }

    for (const ast of asteroids) {
      let body = this.asteroidBodies.get(ast.id);
      if (!body) {
        const verts = getWorldVertices(ast);
        // Use convex hull/fromVertices approximation safely falling back to polygon circle
        try {
          body = Matter.Bodies.fromVertices(
            ast.x,
            ast.y,
            [verts],
            {
              isStatic: true,
              restitution: 0.65,
              friction: 0.15,
              collisionFilter: { category: 0x0002, mask: 0x0001 },
            },
            false
          );
        } catch {
          body = Matter.Bodies.circle(ast.x, ast.y, ast.radius * 0.85, {
            isStatic: true,
            restitution: 0.65,
            collisionFilter: { category: 0x0002, mask: 0x0001 },
          });
        }
        if (body) {
          Matter.Composite.add(this.engine.world, body);
          this.asteroidBodies.set(ast.id, body);
        }
      } else {
        Matter.Body.setPosition(body, { x: ast.x, y: ast.y });
        Matter.Body.setAngle(body, ast.angle);
      }
    }
  }

  public update(players: PlayerState[], dt: number) {
    const activePlayerIds = new Set<string>();

    for (const p of players) {
      if (p.ragdollTimer > 0 && p.respawnTimer <= 0 && !p.eliminated) {
        activePlayerIds.add(p.id);
        let rag = this.active.get(p.id);
        if (!rag) {
          if (this.active.size >= this.maxRagdolls) {
            const oldestKey = this.active.keys().next().value;
            if (oldestKey) this.remove(oldestKey);
          }
          rag = this.spawnRagdoll(p);
          this.active.set(p.id, rag);
        }
        // Softly anchor torso toward authoritative server/sim position to avoid desync
        const torso = rag.limbs[1].body;
        const dx = p.x - torso.position.x;
        const dy = p.y - torso.position.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 65) {
          Matter.Body.setPosition(torso, { x: p.x, y: p.y });
          Matter.Body.setVelocity(torso, { x: p.vx * (1 / 60), y: p.vy * (1 / 60) });
        } else {
          Matter.Body.setVelocity(torso, {
            x: torso.velocity.x * 0.55 + p.vx * (1 / 60) * 0.45 + dx * 0.08,
            y: torso.velocity.y * 0.55 + p.vy * (1 / 60) * 0.45 + dy * 0.08,
          });
        }
        rag.ttl = p.ragdollTimer;
      }
    }

    // Remove finished ragdolls
    for (const id of Array.from(this.active.keys())) {
      if (!activePlayerIds.has(id)) {
        this.remove(id);
      }
    }

    if (this.active.size > 0) {
      Matter.Engine.update(this.engine, Math.min(33, dt * 1000));
    }
  }

  private spawnRagdoll(p: PlayerState): ActiveRagdoll {
    const composite = Matter.Composite.create();
    const x = p.x;
    const y = p.y;
    const vx = p.vx * (1 / 60);
    const vy = p.vy * (1 / 60);
    const spin = p.ragdollSpin * 0.015;
    const group = Matter.Body.nextGroup(true);
    const baseOpts: Matter.IChamferableBodyDefinition = {
      collisionFilter: { group, category: 0x0001, mask: 0x0002 },
      restitution: 0.65,
      frictionAir: 0.025,
      density: 0.002,
    };

    const head = Matter.Bodies.circle(x, y - 16, 7.5, baseOpts);
    const torso = Matter.Bodies.rectangle(x, y - 2, 13, 18, { ...baseOpts, chamfer: { radius: 4 } });
    const upperArmL = Matter.Bodies.rectangle(x - 10, y - 5, 10, 4.5, baseOpts);
    const forearmL = Matter.Bodies.rectangle(x - 18, y - 5, 9, 4, baseOpts);
    const upperArmR = Matter.Bodies.rectangle(x + 10, y - 5, 10, 4.5, baseOpts);
    const forearmR = Matter.Bodies.rectangle(x + 18, y - 5, 9, 4, baseOpts);
    const thighL = Matter.Bodies.rectangle(x - 4.5, y + 12, 5, 10, baseOpts);
    const shinL = Matter.Bodies.rectangle(x - 4.5, y + 21, 4.5, 9, baseOpts);
    const thighR = Matter.Bodies.rectangle(x + 4.5, y + 12, 5, 10, baseOpts);
    const shinR = Matter.Bodies.rectangle(x + 4.5, y + 21, 4.5, 9, baseOpts);

    const limbs: RagdollLimb[] = [
      { name: 'head', body: head, w: 15, h: 15, color: '#F8FAFC' },
      { name: 'torso', body: torso, w: 13, h: 18, color: p.color },
      { name: 'upperArmL', body: upperArmL, w: 10, h: 4.5, color: p.color },
      { name: 'forearmL', body: forearmL, w: 9, h: 4, color: '#CBD5E1' },
      { name: 'upperArmR', body: upperArmR, w: 10, h: 4.5, color: p.color },
      { name: 'forearmR', body: forearmR, w: 9, h: 4, color: '#CBD5E1' },
      { name: 'thighL', body: thighL, w: 5, h: 10, color: '#334155' },
      { name: 'shinL', body: shinL, w: 4.5, h: 9, color: '#E2E8F0' },
      { name: 'thighR', body: thighR, w: 5, h: 10, color: '#334155' },
      { name: 'shinR', body: shinR, w: 4.5, h: 9, color: '#E2E8F0' },
    ];

    const joint = (
      bodyA: Matter.Body,
      pointA: Matter.Vector,
      bodyB: Matter.Body,
      pointB: Matter.Vector
    ) =>
      Matter.Constraint.create({
        bodyA,
        pointA,
        bodyB,
        pointB,
        stiffness: 0.85,
        damping: 0.15,
        length: 0.5,
      });

    const constraints = [
      joint(head, { x: 0, y: 7 }, torso, { x: 0, y: -9 }),
      joint(torso, { x: -6, y: -5 }, upperArmL, { x: 4.5, y: 0 }),
      joint(upperArmL, { x: -4.5, y: 0 }, forearmL, { x: 4, y: 0 }),
      joint(torso, { x: 6, y: -5 }, upperArmR, { x: -4.5, y: 0 }),
      joint(upperArmR, { x: 4.5, y: 0 }, forearmR, { x: -4, y: 0 }),
      joint(torso, { x: -4, y: 8.5 }, thighL, { x: 0, y: -4.5 }),
      joint(thighL, { x: 0, y: 4.5 }, shinL, { x: 0, y: -4 }),
      joint(torso, { x: 4, y: 8.5 }, thighR, { x: 0, y: -4.5 }),
      joint(thighR, { x: 0, y: 4.5 }, shinR, { x: 0, y: -4 }),
    ];

    for (const limb of limbs) {
      Matter.Body.setVelocity(limb.body, {
        x: vx + (Math.random() - 0.5) * 1.4,
        y: vy + (Math.random() - 0.5) * 1.4,
      });
      Matter.Body.setAngularVelocity(limb.body, spin + (Math.random() - 0.5) * 0.25);
    }

    Matter.Composite.add(composite, [...limbs.map((l) => l.body), ...constraints]);
    Matter.Composite.add(this.engine.world, composite);

    return {
      playerId: p.id,
      color: p.color,
      limbs,
      constraints,
      composite,
      ttl: p.ragdollTimer,
    };
  }

  public get(playerId: string): ActiveRagdoll | undefined {
    return this.active.get(playerId);
  }

  public remove(playerId: string) {
    const rag = this.active.get(playerId);
    if (rag) {
      Matter.Composite.remove(this.engine.world, rag.composite);
      this.active.delete(playerId);
    }
  }

  public clear() {
    for (const id of Array.from(this.active.keys())) {
      this.remove(id);
    }
    for (const [, body] of this.asteroidBodies.entries()) {
      Matter.Composite.remove(this.engine.world, body);
    }
    this.asteroidBodies.clear();
  }
}
