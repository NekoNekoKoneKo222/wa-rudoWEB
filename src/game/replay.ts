import { BestMomentClip, ReplayFrame, WorldState } from './types';

const RECORD_INTERVAL = 1 / 16; // 16Hz snapshot ring buffer
const BUFFER_SECONDS = 12;
const MAX_FRAMES = Math.ceil(BUFFER_SECONDS / RECORD_INTERVAL);

export class ReplayRecorder {
  private frames: ReplayFrame[] = [];
  private timer = 0;
  private bestScore = 0;
  private bestClip: BestMomentClip | null = null;
  private enabled = true;

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  public reset() {
    this.frames = [];
    this.timer = 0;
    this.bestScore = 0;
    this.bestClip = null;
  }

  public record(world: WorldState, dt: number, camX: number, camY: number, camZoom: number, camAngle: number) {
    if (!this.enabled) return;
    this.timer += dt;
    if (this.timer < RECORD_INTERVAL) return;
    this.timer -= RECORD_INTERVAL;

    const frame: ReplayFrame = {
      t: Math.round(world.timeElapsed * 100) / 100,
      camX: Math.round(camX),
      camY: Math.round(camY),
      camZoom: Math.round(camZoom * 100) / 100,
      camAngle: Math.round(camAngle * 1000) / 1000,
      players: world.players.map((p) => ({
        id: p.id,
        name: p.name,
        color: p.color,
        x: Math.round(p.x),
        y: Math.round(p.y),
        angle: Math.round(p.angle * 100) / 100,
        aimAngle: Math.round(p.aimAngle * 100) / 100,
        hp: Math.round(p.hp),
        ragdoll: p.ragdollTimer > 0,
        alive: p.respawnTimer <= 0 && !p.eliminated,
      })),
      asteroids: world.asteroids.slice(0, 65).map((a) => ({
        id: a.id,
        x: Math.round(a.x),
        y: Math.round(a.y),
        angle: Math.round(a.angle * 100) / 100,
        radius: Math.round(a.radius),
        color: a.color,
        rimColor: a.rimColor,
        verts: a.localVertices.map((v) => ({ x: Math.round(v.x), y: Math.round(v.y) })),
      })),
      projectiles: world.projectiles.slice(0, 40).map((pr) => ({
        x: Math.round(pr.x),
        y: Math.round(pr.y),
        r: pr.radius,
        color: pr.color,
      })),
    };

    this.frames.push(frame);
    if (this.frames.length > MAX_FRAMES) {
      this.frames.shift();
    }
  }

  public considerMoment(label: string, score: number, focusPlayerId: string | null) {
    if (!this.enabled || this.frames.length < 4) return;
    if (score >= this.bestScore) {
      this.bestScore = score;
      this.bestClip = {
        label,
        score,
        focusPlayerId,
        recordedAt: Date.now(),
        frames: this.frames.map((f) => ({
          ...f,
          players: f.players.map((p) => ({ ...p })),
          asteroids: f.asteroids.map((a) => ({ ...a })),
          projectiles: f.projectiles.map((pr) => ({ ...pr })),
        })),
      };
    }
  }

  public getBestClip(): BestMomentClip | null {
    if (this.bestClip && this.bestClip.frames.length >= 4) return this.bestClip;
    if (this.frames.length >= 4) {
      return {
        label: 'MATCH HIGHLIGHT',
        score: 1,
        focusPlayerId: this.frames[this.frames.length - 1]?.players[0]?.id ?? null,
        recordedAt: Date.now(),
        frames: [...this.frames],
      };
    }
    return null;
  }
}
