import {
  CONSTANTS,
  type Difficulty,
  type DroppedWeapon,
  type GameEvent,
  type KillLogEntry,
  type MapBox,
  type MapId,
  type PlayerInput,
  type PlayerState,
  type PortalNode,
  type Projectile,
  type SimulationSnapshot,
  type WeaponId,
  type WeaponInstance,
} from './types';
import { createMapInstance, findSafe2DReturnPos, updateMovingBoxes } from './maps';
import { WEAPON_LIST, WEAPONS } from './weapons';

const BOT_NAMES = [
  'VECTRA',
  'KESTREL',
  'ZERO-9',
  'PHANTOM',
  'CIPHER',
  'STRIDER',
  'NOVA-X',
  'SHARD',
];

export const PLAYER_COLORS: Array<{ css: string; hex: number }> = [
  { css: '#38bdf8', hex: 0x38bdf8 }, // Cyan
  { css: '#f97316', hex: 0xf97316 }, // Orange
  { css: '#a855f7', hex: 0xa855f7 }, // Violet
  { css: '#22c55e', hex: 0x22c55e }, // Emerald
  { css: '#f43f5e', hex: 0xf43f5e }, // Rose
  { css: '#eab308', hex: 0xeab308 }, // Amber
  { css: '#ec4899', hex: 0xec4899 }, // Pink
  { css: '#14b8a6', hex: 0x14b8a6 }, // Teal
];

let uidCounter = 1;
export function nextUid(prefix: string): string {
  return `${prefix}_${(uidCounter++).toString(36)}_${Math.floor(Math.random() * 1000).toString(36)}`;
}

export function createEmptyInput(): PlayerInput {
  return {
    moveX: 0,
    moveZ: 0,
    jumpPressed: false,
    jumpHeld: false,
    crouch: false,
    dashPressed: false,
    shiftPressed: false,
    shootHeld: false,
    shootPressed: false,
    shootReleased: false,
    reloadPressed: false,
    interactPressed: false,
    throwPressed: false,
    parryPressed: false,
    flattenHeld: false,
    aimX: 1,
    aimY: 0,
    aimZ: 0,
    aimAngle: 0,
  };
}

export function createWeaponInstance(weaponId: WeaponId): WeaponInstance {
  const def = WEAPONS[weaponId];
  return {
    uid: nextUid('wpn'),
    weaponId,
    ammo: def.magSize,
    maxAmmo: def.magSize,
    reloading: false,
    reloadTimer: 0,
    cooldown: 0,
    boomerangOut: false,
  };
}

export class GameSimulation {
  public mapId: MapId = 'factory';
  public phase: 'lobby' | 'playing' | 'results' = 'playing';
  public tick = 0;
  public elapsed = 0;
  public matchDuration = 180;
  public timeRemaining = 180;
  public players: PlayerState[] = [];
  public droppedWeapons: DroppedWeapon[] = [];
  public projectiles: Projectile[] = [];
  public portals: PortalNode[] = [];
  public boxes: MapBox[] = [];
  public killLog: KillLogEntry[] = [];
  public events: GameEvent[] = [];
  private spawnCursor = 0;
  private inputs = new Map<string, PlayerInput>();
  private mapWeaponRespawnTimer = 0;
  private mapDef = createMapInstance('factory').def;
  private isTraining = false;

  constructor(mapId: MapId = 'factory', matchMinutes: 3 | 4 | 5 = 3, isTraining = false) {
    this.loadMap(mapId, matchMinutes, isTraining);
  }

  public loadMap(mapId: MapId, matchMinutes: 3 | 4 | 5 = 3, isTraining = false): void {
    this.mapId = mapId;
    this.isTraining = isTraining;
    const inst = createMapInstance(mapId);
    this.mapDef = inst.def;
    this.boxes = inst.boxes;
    this.portals = inst.portals;
    this.droppedWeapons = [];
    this.projectiles = [];
    this.killLog = [];
    this.events = [];
    this.tick = 0;
    this.elapsed = 0;
    this.matchDuration = isTraining ? 9999 : matchMinutes * 60;
    this.timeRemaining = this.matchDuration;
    this.spawnCursor = 0;
    this.phase = 'playing';

    // Spawn initial map pickup weapons
    for (const sp of this.mapDef.weaponSpawns) {
      this.spawnDroppedWeapon(sp.weaponId, sp.x, sp.y, sp.z, 0, 0, 0);
    }
  }

  public setInput(playerId: string, input: PlayerInput): void {
    this.inputs.set(playerId, input);
  }

  public consumeOneShotInputs(playerId: string): void {
    const inp = this.inputs.get(playerId);
    if (!inp) return;
    inp.jumpPressed = false;
    inp.dashPressed = false;
    inp.shiftPressed = false;
    inp.shootPressed = false;
    inp.shootReleased = false;
    inp.reloadPressed = false;
    inp.interactPressed = false;
    inp.throwPressed = false;
    inp.parryPressed = false;
    inp.slotSwitch = undefined;
  }

  private getNextSpawn(): { x: number; y: number; z: number } {
    const pts = this.mapDef.spawnPoints;
    const pt = pts[this.spawnCursor % pts.length];
    this.spawnCursor++;
    return { x: pt.x, y: pt.y, z: pt.z };
  }

  public addPlayer(opts: {
    id: string;
    name: string;
    isBot: boolean;
    botDifficulty?: Difficulty;
    weaponId?: WeaponId;
    colorIndex?: number;
  }): PlayerState {
    const c = PLAYER_COLORS[(opts.colorIndex ?? this.players.length) % PLAYER_COLORS.length];
    const sp = this.getNextSpawn();
    const primary = createWeaponInstance(opts.weaponId ?? 'PISTOL');
    const secondary = createWeaponInstance(opts.weaponId === 'PISTOL' ? 'SHOTGUN' : 'PISTOL');

    const p: PlayerState = {
      id: opts.id,
      name: opts.name.slice(0, 14),
      isBot: opts.isBot,
      botDifficulty: opts.botDifficulty ?? 'NORMAL',
      color: c.css,
      colorHex: c.hex,
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: sp.x <= 0 ? 1 : -1,
      aimAngle: sp.x <= 0 ? 0 : Math.PI,
      aimDirX: sp.x <= 0 ? 1 : -1,
      aimDirY: 0,
      aimDirZ: 0,
      grounded: false,
      wallSlideDir: 0,
      jumpsLeft: 2,
      crouching: false,
      sliding: false,
      slideTimer: 0,
      dashTimer: 0,
      dashCooldown: 0,
      hp: CONSTANTS.PLAYER_MAX_HP,
      maxHp: CONSTANTS.PLAYER_MAX_HP,
      alive: true,
      respawnTimer: 0,
      invulnTimer: 1.0,
      stunTimer: 0,
      ragdollTimer: 0,
      ragdollSeed: Math.random() * 100,
      dimMode: '2D',
      dimTimer: 0,
      dimCooldown: 0,
      paperFlatten: false,
      afterimageTimer: 0,
      backsideBuffTimer: 0,
      lastShiftTime: -10,
      lastReturnX: sp.x,
      crushImmunityTimer: 0,
      slots: [primary, secondary],
      activeSlot: 0,
      chargeRatio: 0,
      charging: false,
      parryTimer: 0,
      parryCooldown: 0,
      stealAnimTimer: 0,
      meleeTimer: 0,
      meleeCombo: 0,
      recoilOffset: 0,
      muzzleFlashTimer: 0,
      hitFlashTimer: 0,
      poise: 100,
      grappleActive: false,
      grappleTargetX: 0,
      grappleTargetY: 0,
      grappleTargetZ: 0,
      grappleTargetId: null,
      grappleKind: 'none',
      ko: 0,
      deaths: 0,
      steals: 0,
      dodges: 0,
      portalCooldown: 0,
      lastAttackerId: null,
      lastWeaponName: 'UNARMED',
      botThinkTimer: 0,
      botStrafeDir: Math.random() > 0.5 ? 1 : -1,
      botTargetId: null,
      botWantShiftTimer: 1.5 + Math.random() * 3,
      connected: true,
    };

    this.players.push(p);
    this.inputs.set(p.id, createEmptyInput());
    return p;
  }

  public removePlayer(id: string): void {
    this.players = this.players.filter((p) => p.id !== id);
    this.inputs.delete(id);
    this.portals = this.portals.filter((pt) => pt.ownerId !== id || pt.permanent);
  }

  public fillBots(targetTotal: number, difficulty: Difficulty): void {
    let idx = 0;
    while (this.players.length < Math.min(targetTotal, CONSTANTS.MAX_PLAYERS)) {
      const botWeapon = WEAPON_LIST[Math.floor(Math.random() * WEAPON_LIST.length)];
      this.addPlayer({
        id: nextUid('bot'),
        name: BOT_NAMES[idx % BOT_NAMES.length],
        isBot: true,
        botDifficulty: difficulty,
        weaponId: botWeapon,
        colorIndex: this.players.length,
      });
      idx++;
    }
  }

  public getActiveWeapon(p: PlayerState): WeaponInstance | null {
    return p.slots[p.activeSlot];
  }

  public spawnDroppedWeapon(
    weaponId: WeaponId,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    opts?: {
      uid?: string;
      ammo?: number;
      thrownById?: string | null;
      isThrown?: boolean;
      isBoomerang?: boolean;
      pickupCooldown?: number;
    }
  ): DroppedWeapon {
    const def = WEAPONS[weaponId];
    const dw: DroppedWeapon = {
      uid: opts?.uid ?? nextUid('drop'),
      weaponId,
      ammo: opts?.ammo ?? def.magSize,
      maxAmmo: def.magSize,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      vRotZ: opts?.isBoomerang ? 24 : opts?.isThrown ? 16 : (Math.random() - 0.5) * 6,
      thrownById: opts?.thrownById ?? null,
      isThrown: opts?.isThrown ?? false,
      isBoomerang: opts?.isBoomerang ?? false,
      boomerangReturn: false,
      boomerangTimer: 0,
      grounded: false,
      pickupCooldown: opts?.pickupCooldown ?? 0.25,
      lifetime: 40,
    };
    this.droppedWeapons.push(dw);
    return dw;
  }

  public emit(ev: GameEvent): void {
    this.events.push(ev);
  }

  public step(dt: number, clearEvents = true): void {
    if (clearEvents) this.events = [];
    if (this.phase !== 'playing') return;

    this.tick++;
    this.elapsed += dt;
    if (!this.isTraining) {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.phase = 'results';
        return;
      }
    }

    // 1. Update moving platforms, elevators, shifting walls, destructible respawns
    updateMovingBoxes(this.boxes, this.elapsed, dt);

    // 2. Periodically top up map weapons if low
    this.mapWeaponRespawnTimer += dt;
    if (this.mapWeaponRespawnTimer >= 14) {
      this.mapWeaponRespawnTimer = 0;
      if (this.droppedWeapons.length < 6) {
        const sp = this.mapDef.weaponSpawns[Math.floor(Math.random() * this.mapDef.weaponSpawns.length)];
        const randomW = WEAPON_LIST[Math.floor(Math.random() * WEAPON_LIST.length)];
        this.spawnDroppedWeapon(randomW, sp.x, sp.y + 0.5, sp.z, 0, 2, 0, { pickupCooldown: 0 });
      }
    }

    // 3. Update bots and players
    for (const p of this.players) {
      if (p.isBot) {
        const botInput = this.computeBotInput(p, dt);
        this.inputs.set(p.id, botInput);
      }
      const inp = this.inputs.get(p.id) ?? createEmptyInput();
      this.updatePlayer(p, inp, dt);
      if (!p.isBot) this.consumeOneShotInputs(p.id);
    }

    // 4. Update projectiles
    this.updateProjectiles(dt);

    // 5. Update dropped & thrown & boomerang weapons
    this.updateDroppedWeapons(dt);

    // 6. Prune old kill log entries (keep latest 5)
    if (this.killLog.length > 5) {
      this.killLog = this.killLog.slice(-5);
    }
  }

  private respawnPlayer(p: PlayerState): void {
    const sp = this.getNextSpawn();
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.hp = p.maxHp;
    p.alive = true;
    p.respawnTimer = 0;
    p.ragdollTimer = 0;
    p.stunTimer = 0;
    p.invulnTimer = 1.6;
    p.dimMode = '2D';
    p.dimTimer = 0;
    p.dimCooldown = 0;
    p.paperFlatten = false;
    p.grappleActive = false;
    p.grappleKind = 'none';
    p.grappleTargetId = null;
    p.charging = false;
    p.chargeRatio = 0;
    p.poise = 100;
    p.jumpsLeft = 2;
    p.crouching = false;
    p.sliding = false;
    p.lastAttackerId = null;
    if (!p.slots[0] && !p.slots[1]) {
      p.slots[0] = createWeaponInstance('PISTOL');
      p.activeSlot = 0;
    } else if (!p.slots[p.activeSlot]) {
      p.activeSlot = p.slots[0] ? 0 : 1;
    }
    // Clear stale boomerang lock
    for (const s of p.slots) {
      if (s && s.weaponId === 'BOOMERANG_GUN') {
        s.boomerangOut = false;
        s.ammo = 1;
      }
    }
  }

  private updatePlayer(p: PlayerState, inp: PlayerInput, dt: number): void {
    // Decrement passive timers
    p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    p.stunTimer = Math.max(0, p.stunTimer - dt);
    p.dashCooldown = Math.max(0, p.dashCooldown - dt);
    p.parryTimer = Math.max(0, p.parryTimer - dt);
    p.parryCooldown = Math.max(0, p.parryCooldown - dt);
    p.afterimageTimer = Math.max(0, p.afterimageTimer - dt);
    p.backsideBuffTimer = Math.max(0, p.backsideBuffTimer - dt);
    p.crushImmunityTimer = Math.max(0, p.crushImmunityTimer - dt);
    p.stealAnimTimer = Math.max(0, p.stealAnimTimer - dt);
    p.meleeTimer = Math.max(0, p.meleeTimer - dt);
    p.recoilOffset = Math.max(0, p.recoilOffset - dt * 2.8);
    p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);
    p.hitFlashTimer = Math.max(0, p.hitFlashTimer - dt);
    p.portalCooldown = Math.max(0, p.portalCooldown - dt);
    p.poise = Math.min(100, p.poise + dt * 16);

    if (!p.alive) {
      p.respawnTimer -= dt;
      p.ragdollTimer = Math.max(0, p.ragdollTimer - dt);
      // Light ragdoll tumble velocity
      p.vy += CONSTANTS.GRAVITY * dt * 0.75;
      p.x += p.vx * dt;
      p.y = Math.max(0.25, p.y + p.vy * dt);
      p.z += p.vz * dt;
      p.vx *= 0.94;
      p.vz *= 0.94;
      if (p.respawnTimer <= 0) {
        this.respawnPlayer(p);
      }
      return;
    }

    // Slot switch
    if (inp.slotSwitch === 0 || inp.slotSwitch === 1) {
      if (p.activeSlot !== inp.slotSwitch) {
        p.activeSlot = inp.slotSwitch;
        p.charging = false;
        p.chargeRatio = 0;
      }
    }

    // Update weapon timers & reload
    const activeWpn = this.getActiveWeapon(p);
    for (const s of p.slots) {
      if (!s) continue;
      s.cooldown = Math.max(0, s.cooldown - dt);
      if (s.reloading) {
        s.reloadTimer -= dt;
        if (s.reloadTimer <= 0) {
          s.reloading = false;
          s.ammo = s.maxAmmo;
        }
      }
    }

    // DIMENSION SHIFT logic
    if (p.dimMode === '3D') {
      p.dimTimer -= dt;
      if (p.dimTimer <= 0 || inp.shiftPressed) {
        this.exit3DMode(p);
      }
    } else {
      if (p.dimCooldown > 0) {
        p.dimCooldown = Math.max(0, p.dimCooldown - dt);
      }
      if (inp.shiftPressed && p.dimCooldown <= 0 && p.stunTimer <= 0) {
        this.enter3DMode(p);
      }
    }

    // PAPER FLATTEN (only in 3D)
    p.paperFlatten = p.dimMode === '3D' && inp.flattenHeld;

    // Ragdoll knockback recovery (alive but launched by heavy hit)
    if (p.ragdollTimer > 0) {
      p.ragdollTimer = Math.max(0, p.ragdollTimer - dt);
      this.integratePlayerPhysics(p, dt, true);
      return;
    }

    // Aim update
    const aimLen = Math.hypot(inp.aimX, inp.aimY, inp.aimZ);
    if (aimLen > 0.001) {
      p.aimDirX = inp.aimX / aimLen;
      p.aimDirY = inp.aimY / aimLen;
      p.aimDirZ = p.dimMode === '2D' ? 0 : inp.aimZ / aimLen;
      const xyLen = Math.hypot(p.aimDirX, p.aimDirY);
      if (xyLen > 0.05) {
        p.aimAngle = Math.atan2(p.aimDirY, p.aimDirX);
      }
      if (Math.abs(p.aimDirX) > 0.12) {
        p.facing = p.aimDirX >= 0 ? 1 : -1;
      }
    }

    // Handle active grapple tether
    if (p.grappleActive) {
      const dx = p.grappleTargetX - p.x;
      const dy = p.grappleTargetY - (p.y + 1.0);
      const dz = p.grappleTargetZ - p.z;
      const dist = Math.hypot(dx, dy, dz);
      if (p.grappleKind === 'terrain') {
        if (dist < 1.3 || inp.jumpPressed) {
          p.grappleActive = false;
          p.grappleKind = 'none';
          p.jumpsLeft = 1;
        } else {
          const speed = 26;
          p.vx = (dx / dist) * speed;
          p.vy = (dy / dist) * speed;
          p.vz = p.dimMode === '3D' ? (dz / dist) * speed : 0;
        }
      } else {
        p.grappleActive = false;
      }
    }

    const canControl = p.stunTimer <= 0;

    // Movement input
    let moveX = canControl ? Math.max(-1, Math.min(1, inp.moveX)) : 0;
    let moveZ = canControl && p.dimMode === '3D' ? Math.max(-1, Math.min(1, inp.moveZ)) : 0;
    const moveMag = Math.hypot(moveX, moveZ);
    if (moveMag > 1) {
      moveX /= moveMag;
      moveZ /= moveMag;
    }

    // Crouch / Slide
    p.crouching = canControl && inp.crouch && p.grounded;
    if (p.crouching && Math.abs(p.vx) > 6.5 && !p.sliding && p.dashTimer <= 0) {
      p.sliding = true;
      p.slideTimer = 0.45;
      p.vx = Math.sign(p.vx) * 14.5;
    }
    if (p.sliding) {
      p.slideTimer -= dt;
      if (p.slideTimer <= 0 || !inp.crouch) p.sliding = false;
    }

    // Dash
    if (canControl && inp.dashPressed && p.dashCooldown <= 0 && p.dashTimer <= 0) {
      p.dashTimer = CONSTANTS.DASH_DURATION;
      p.dashCooldown = CONSTANTS.DASH_COOLDOWN;
      p.afterimageTimer = 0.3;
      const dx = Math.abs(moveX) > 0.1 || Math.abs(moveZ) > 0.1 ? moveX : p.facing;
      const dz = p.dimMode === '3D' ? moveZ : 0;
      const dlen = Math.hypot(dx, dz) || 1;
      p.vx = (dx / dlen) * CONSTANTS.DASH_SPEED;
      p.vz = (dz / dlen) * CONSTANTS.DASH_SPEED;
      p.vy = Math.max(p.vy, 1.5);
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vy *= 0.6;
    } else if (!p.grappleActive) {
      const targetSpeed = p.dimMode === '3D' ? CONSTANTS.MOVE_SPEED_3D : CONSTANTS.MOVE_SPEED;
      const speedMod = p.crouching && !p.sliding ? 0.55 : p.paperFlatten ? 1.08 : 1.0;
      const accel = p.grounded ? 52 : 30;
      const targetVx = moveX * targetSpeed * speedMod;
      const targetVz = p.dimMode === '3D' ? moveZ * targetSpeed * speedMod : 0;

      if (!p.sliding) {
        p.vx += Math.max(-accel * dt, Math.min(accel * dt, targetVx - p.vx));
        if (p.dimMode === '3D') {
          p.vz += Math.max(-accel * dt, Math.min(accel * dt, targetVz - p.vz));
        } else {
          p.vz = 0;
        }
      } else {
        p.vx *= 0.96;
      }
    }

    // Jumping: Ground jump, Wall jump, Double jump
    if (canControl && inp.jumpPressed) {
      if (p.grounded) {
        p.vy = CONSTANTS.JUMP_SPEED;
        p.grounded = false;
        p.jumpsLeft = 1;
        p.sliding = false;
      } else if (p.wallSlideDir !== 0 && p.dimMode === '2D') {
        p.vy = CONSTANTS.WALL_JUMP_Y;
        p.vx = -p.wallSlideDir * CONSTANTS.WALL_JUMP_X;
        p.facing = -p.wallSlideDir;
        p.wallSlideDir = 0;
        p.jumpsLeft = 1;
        p.afterimageTimer = 0.18;
      } else if (p.jumpsLeft > 0) {
        p.vy = CONSTANTS.DOUBLE_JUMP_SPEED;
        p.jumpsLeft--;
        p.afterimageTimer = 0.2;
      }
    }

    // Apply physics & collisions
    this.integratePlayerPhysics(p, dt, false);

    // Parry
    if (canControl && inp.parryPressed && p.parryCooldown <= 0) {
      p.parryTimer = CONSTANTS.PARRY_WINDOW;
      p.parryCooldown = CONSTANTS.PARRY_COOLDOWN;
      this.emit({ type: 'parry', x: p.x, y: p.y + 1.1, z: p.z, actorId: p.id, color: p.color });
    }

    // Weapon Pickup / Steal (E)
    if (canControl && inp.interactPressed) {
      this.tryInteractOrSteal(p);
    }

    // Weapon Throw (F)
    if (canControl && inp.throwPressed && activeWpn) {
      this.throwActiveWeapon(p);
    }

    // Reload (R)
    if (canControl && inp.reloadPressed && activeWpn && !activeWpn.reloading && activeWpn.ammo < activeWpn.maxAmmo && !activeWpn.boomerangOut) {
      const def = WEAPONS[activeWpn.weaponId];
      activeWpn.reloading = true;
      activeWpn.reloadTimer = def.reloadTime;
      this.emit({ type: 'reload', x: p.x, y: p.y + 1.1, z: p.z, actorId: p.id, weaponId: activeWpn.weaponId });
    }

    // Shooting or Unarmed Melee
    if (canControl) {
      if (!activeWpn) {
        if (inp.shootPressed && p.meleeTimer <= 0) {
          this.performMelee(p);
        }
      } else {
        const def = WEAPONS[activeWpn.weaponId];
        if (def.chargeTime > 0) {
          // Railgun charge
          if (inp.shootHeld && !activeWpn.reloading && activeWpn.ammo > 0 && activeWpn.cooldown <= 0) {
            p.charging = true;
            p.chargeRatio = Math.min(1, p.chargeRatio + dt / def.chargeTime);
          } else if (p.charging && (inp.shootReleased || !inp.shootHeld)) {
            if (p.chargeRatio >= 0.35) {
              this.fireWeapon(p, activeWpn, p.chargeRatio);
            }
            p.charging = false;
            p.chargeRatio = 0;
          }
        } else {
          const wantsFire = def.automatic ? inp.shootHeld : inp.shootPressed || inp.shootHeld;
          if (wantsFire && activeWpn.cooldown <= 0 && !activeWpn.reloading && !activeWpn.boomerangOut) {
            if (activeWpn.ammo > 0) {
              this.fireWeapon(p, activeWpn, 1);
            } else {
              activeWpn.reloading = true;
              activeWpn.reloadTimer = def.reloadTime;
              this.emit({ type: 'reload', x: p.x, y: p.y + 1.1, z: p.z, actorId: p.id, weaponId: activeWpn.weaponId });
            }
          }
        }
      }
    }

    // Portal teleport check for players
    this.checkPortalTeleportPlayer(p);

    // Void fall KO check (Fractured Space)
    if (p.y < -8) {
      this.applyDamage(p, 999, p.lastAttackerId, 'VOID FALL', 0, -1, 0, true);
    }
  }

  private enter3DMode(p: PlayerState): void {
    // Check DIMENSION DODGE: is any enemy projectile about to hit within DODGE_WINDOW?
    let dodged = false;
    for (const pr of this.projectiles) {
      if (pr.ownerId === p.id) continue;
      const dist = Math.hypot(pr.x - p.x, pr.y - (p.y + 1.0), pr.z - p.z);
      if (dist < 4.5) {
        const toPx = p.x - pr.x;
        const toPy = p.y + 1.0 - pr.y;
        const dot = toPx * pr.vx + toPy * pr.vy;
        if (dot > 0) {
          dodged = true;
          break;
        }
      }
    }

    p.dimMode = '3D';
    p.dimTimer = CONSTANTS.SHIFT_DURATION;
    p.afterimageTimer = 0.55;
    p.lastShiftTime = this.elapsed;
    p.lastReturnX = p.x;
    // Slight initial depth hop so user immediately FEELS entering 3D!
    p.vz = -3.8;

    this.emit({ type: 'shift', x: p.x, y: p.y + 1.0, z: p.z, actorId: p.id, color: '#a855f7', label: '3D SHIFT' });

    if (dodged) {
      p.dodges++;
      p.invulnTimer = Math.max(p.invulnTimer, 0.45);
      p.afterimageTimer = 0.9;
      this.emit({
        type: 'dodge',
        x: p.x,
        y: p.y + 1.3,
        z: p.z,
        actorId: p.id,
        color: '#c084fc',
        label: 'DIMENSION DODGE!',
      });
    }
  }

  private exit3DMode(p: PlayerState): void {
    const oldX = p.x;
    const oldZ = p.z;
    const height = p.crouching ? CONSTANTS.PLAYER_CROUCH_HEIGHT : CONSTANTS.PLAYER_HEIGHT;
    const safe = findSafe2DReturnPos(p.x, p.y, this.boxes, CONSTANTS.PLAYER_RADIUS, height);

    p.x = safe.x;
    p.y = safe.y;
    p.z = safe.z; // always 0
    p.vz = 0;
    p.dimMode = '2D';
    p.dimTimer = 0;
    p.dimCooldown = CONSTANTS.SHIFT_COOLDOWN; // cooldown starts AFTER 3D ends!
    p.paperFlatten = false;
    p.afterimageTimer = 0.4;

    this.emit({ type: 'shift', x: p.x, y: p.y + 1.0, z: p.z, actorId: p.id, color: '#38bdf8', label: '2D RETURN' });

    // Check BACKSIDE ATTACK buff: did player flank across an enemy while in 3D?
    if (Math.abs(oldZ) > 0.7 || Math.abs(p.x - p.lastReturnX) > 2.2) {
      for (const other of this.players) {
        if (other.id === p.id || !other.alive) continue;
        const dist = Math.hypot(other.x - p.x, other.y - p.y);
        if (dist < 10.0) {
          const behindEnemy = (other.facing > 0 && p.x < other.x) || (other.facing < 0 && p.x > other.x);
          const crossed = (p.lastReturnX < other.x && oldX > other.x) || (p.lastReturnX > other.x && oldX < other.x);
          if (behindEnemy || crossed) {
            p.backsideBuffTimer = CONSTANTS.BACKSIDE_WINDOW;
            break;
          }
        }
      }
    }

    // Check DIMENSION CRUSH: shockwave when returning to 2D near enemies
    let triggeredCrush = false;
    for (const other of this.players) {
      if (other.id === p.id || !other.alive || other.dimMode !== '2D') continue;
      if (other.crushImmunityTimer > 0) continue;
      const dx = other.x - p.x;
      const dy = other.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= CONSTANTS.CRUSH_RADIUS) {
        triggeredCrush = true;
        other.crushImmunityTimer = CONSTANTS.CRUSH_IMMUNITY; // prevent stunlock loop
        const dirX = dx >= 0 ? 1 : -1;
        other.vx = dirX * 14.5;
        other.vy = 8.5;
        other.stunTimer = Math.max(other.stunTimer, 0.55);
        this.applyDamage(other, 14, p.id, 'DIMENSION CRUSH', dirX, 0.4, 0, false, 'CRUSH');

        // Chance to knock weapon loose
        if (other.slots[other.activeSlot] && Math.random() < 0.6) {
          this.dropEnemyWeapon(other, dirX * 6, 7.5, 0, p.id);
        }
      }
    }
    if (triggeredCrush) {
      this.emit({
        type: 'crush',
        x: p.x,
        y: p.y + 0.9,
        z: 0,
        actorId: p.id,
        color: '#a855f7',
        radius: CONSTANTS.CRUSH_RADIUS,
        label: 'DIMENSION CRUSH!',
      });
    }
  }

  private integratePlayerPhysics(p: PlayerState, dt: number, isRagdoll: boolean): void {
    const r = CONSTANTS.PLAYER_RADIUS;
    const h = p.crouching ? CONSTANTS.PLAYER_CROUCH_HEIGHT : CONSTANTS.PLAYER_HEIGHT;
    const zHalf = p.paperFlatten ? CONSTANTS.PLAYER_FLATTEN_Z : 0.36;

    // Gravity
    p.vy += CONSTANTS.GRAVITY * dt;
    p.vy = Math.max(-34, p.vy);

    // Move X
    p.x += p.vx * dt;
    p.wallSlideDir = 0;
    for (const b of this.boxes) {
      if (b.destroyed) continue;
      if (b.thinForFlatten && p.paperFlatten) continue; // Paper Flatten passes gap walls!
      const bx0 = b.x - b.w * 0.5;
      const bx1 = b.x + b.w * 0.5;
      const by0 = b.y - b.h * 0.5;
      const by1 = b.y + b.h * 0.5;
      const bz0 = b.z - b.d * 0.5;
      const bz1 = b.z + b.d * 0.5;

      const overlapY = p.y + h - 0.05 > by0 && p.y + 0.08 < by1;
      const overlapZ = p.z + zHalf > bz0 && p.z - zHalf < bz1;
      if (overlapY && overlapZ) {
        if (p.x + r > bx0 && p.x - r < bx1) {
          if (p.vx > 0) {
            p.x = bx0 - r;
            if (!p.grounded && !isRagdoll && b.kind !== 'platform') p.wallSlideDir = 1;
          } else if (p.vx < 0) {
            p.x = bx1 + r;
            if (!p.grounded && !isRagdoll && b.kind !== 'platform') p.wallSlideDir = -1;
          }
          p.vx = isRagdoll ? -p.vx * 0.35 : 0;
        }
      }
    }

    // Move Z (only in 3D mode)
    if (p.dimMode === '3D') {
      p.z += p.vz * dt;
      p.z = Math.max(-CONSTANTS.WORLD_HALF_Z + 0.6, Math.min(CONSTANTS.WORLD_HALF_Z - 0.6, p.z));
      for (const b of this.boxes) {
        if (b.destroyed) continue;
        if (b.thinForFlatten && p.paperFlatten) continue;
        const bx0 = b.x - b.w * 0.5;
        const bx1 = b.x + b.w * 0.5;
        const by0 = b.y - b.h * 0.5;
        const by1 = b.y + b.h * 0.5;
        const bz0 = b.z - b.d * 0.5;
        const bz1 = b.z + b.d * 0.5;

        const overlapX = p.x + r - 0.05 > bx0 && p.x - r + 0.05 < bx1;
        const overlapY = p.y + h - 0.05 > by0 && p.y + 0.08 < by1;
        if (overlapX && overlapY && p.z + zHalf > bz0 && p.z - zHalf < bz1) {
          if (p.vz > 0) p.z = bz0 - zHalf;
          else if (p.vz < 0) p.z = bz1 + zHalf;
          p.vz = 0;
        }
      }
    } else {
      p.z = CONSTANTS.SAFE_2D_Z;
    }

    // Move Y
    p.y += p.vy * dt;
    p.grounded = false;
    for (const b of this.boxes) {
      if (b.destroyed) continue;
      if (b.thinForFlatten && p.paperFlatten) continue;
      const bx0 = b.x - b.w * 0.5;
      const bx1 = b.x + b.w * 0.5;
      const by0 = b.y - b.h * 0.5;
      const by1 = b.y + b.h * 0.5;
      const bz0 = b.z - b.d * 0.5;
      const bz1 = b.z + b.d * 0.5;

      const overlapX = p.x + r - 0.04 > bx0 && p.x - r + 0.04 < bx1;
      const overlapZ = p.z + zHalf > bz0 && p.z - zHalf < bz1;
      if (overlapX && overlapZ && p.y + h > by0 && p.y < by1) {
        if (p.vy <= 0 && p.y >= by1 - 0.9) {
          p.y = by1;
          p.vy = isRagdoll ? Math.abs(p.vy) * 0.3 : 0;
          p.grounded = true;
          p.jumpsLeft = 2;
          // Carry by moving platform or conveyor belt
          if (b.vx) p.x += b.vx * dt;
          if (b.vy) p.y += b.vy * dt;
          if (b.vz && p.dimMode === '3D') p.z += b.vz * dt;
          if (b.kind === 'conveyor' && b.conveyorSpeed) {
            p.x += b.conveyorSpeed * dt;
          }
        } else if (p.vy > 0 && p.y + h <= by0 + 0.8) {
          p.y = by0 - h;
          p.vy = 0;
        }
      }
    }

    // Wall slide friction
    if (p.wallSlideDir !== 0 && p.vy < -3.2 && !isRagdoll) {
      p.vy = -3.2;
    }

    // World bounds clamp X
    p.x = Math.max(-CONSTANTS.WORLD_HALF_X + 1.2, Math.min(CONSTANTS.WORLD_HALF_X - 1.2, p.x));
  }

  private performMelee(p: PlayerState): void {
    p.meleeTimer = 0.28;
    p.meleeCombo = (p.meleeCombo + 1) % 3;
    const reach = 2.5;
    const dmg = p.meleeCombo === 2 ? 24 : 14;
    this.emit({
      type: 'melee',
      x: p.x + p.facing * 1.1,
      y: p.y + 1.1,
      z: p.z,
      actorId: p.id,
      color: p.color,
    });

    for (const other of this.players) {
      if (other.id === p.id || !other.alive) continue;
      if (Math.abs(other.z - p.z) > 1.4) continue;
      const dx = other.x - p.x;
      const dy = other.y - p.y;
      if (Math.hypot(dx, dy) <= reach && (dx * p.facing >= -0.4)) {
        if (other.parryTimer > 0) {
          p.stunTimer = 0.7;
          this.emit({ type: 'parry', x: other.x, y: other.y + 1.2, z: other.z, label: 'PARRIED!', actorId: other.id });
          continue;
        }
        this.applyDamage(other, dmg, p.id, 'MELEE', p.facing, 0.35, 0, p.meleeCombo === 2);
        // Kick combo can knock weapon loose
        if (p.meleeCombo === 2 && other.slots[other.activeSlot]) {
          this.dropEnemyWeapon(other, p.facing * 6, 6, 0, p.id);
        }
      }
    }
  }

  private tryInteractOrSteal(p: PlayerState): void {
    // 1. Check nearby dropped weapon pickup first if holding fewer than 2 weapons, else still prioritize steal if enemy very close!
    let closestEnemy: PlayerState | null = null;
    let closestEnemyDist: number = CONSTANTS.STEAL_RANGE;
    for (const other of this.players) {
      if (other.id === p.id || !other.alive) continue;
      if (!other.slots[other.activeSlot]) continue;
      const dist = Math.hypot(other.x - p.x, other.y - p.y, (other.z - p.z) * 1.1);
      if (dist < closestEnemyDist) {
        closestEnemyDist = dist;
        closestEnemy = other;
      }
    }

    if (closestEnemy) {
      const targetWpn = closestEnemy.slots[closestEnemy.activeSlot]!;
      // Parry defense check!
      if (closestEnemy.parryTimer > 0) {
        p.stunTimer = 0.85;
        this.dropEnemyWeapon(p, -p.facing * 5, 7, 0, closestEnemy.id);
        this.emit({
          type: 'parry',
          x: closestEnemy.x,
          y: closestEnemy.y + 1.4,
          z: closestEnemy.z,
          actorId: closestEnemy.id,
          targetId: p.id,
          label: 'PARRY DISARM!',
          color: '#facc15',
        });
        return;
      }

      // Angle / behind check for Method #2 (Backside Steal)
      const isBehind =
        (closestEnemy.facing > 0 && p.x < closestEnemy.x) ||
        (closestEnemy.facing < 0 && p.x > closestEnemy.x);
      const vuln = WEAPONS[targetWpn.weaponId].stealVulnerability;
      const canSteal =
        isBehind ||
        closestEnemy.stunTimer > 0 ||
        closestEnemy.ragdollTimer > 0 ||
        closestEnemy.poise < 65 ||
        closestEnemyDist < 2.25 ||
        Math.random() < vuln + 0.3;

      if (canSteal) {
        // Remove weapon from enemy atomically (no duplication!)
        closestEnemy.slots[closestEnemy.activeSlot] = null;
        if (closestEnemy.slots[closestEnemy.activeSlot === 0 ? 1 : 0]) {
          closestEnemy.activeSlot = closestEnemy.activeSlot === 0 ? 1 : 0;
        }
        closestEnemy.stunTimer = isBehind ? 0.85 : 0.45;
        closestEnemy.poise = 100;

        // Give stolen weapon directly to thief (keeping exact UID & ammo!)
        this.equipPickedWeapon(p, targetWpn);
        p.steals++;
        p.stealAnimTimer = 0.32;
        this.emit({
          type: 'steal',
          x: (p.x + closestEnemy.x) * 0.5,
          y: p.y + 1.25,
          z: p.z,
          actorId: p.id,
          targetId: closestEnemy.id,
          weaponId: targetWpn.weaponId,
          label: isBehind ? 'BACKSIDE STEAL!' : 'WEAPON STOLEN!',
          color: '#facc15',
        });
        return;
      }
    }

    // 2. Pickup dropped weapon
    let closestDrop: DroppedWeapon | null = null;
    let closestDropDist = 3.0;
    for (const dw of this.droppedWeapons) {
      if (dw.pickupCooldown > 0 || (dw.isBoomerang && dw.thrownById !== p.id)) continue;
      const dist = Math.hypot(dw.x - p.x, dw.y - (p.y + 0.8), (dw.z - p.z) * 1.1);
      if (dist < closestDropDist) {
        closestDropDist = dist;
        closestDrop = dw;
      }
    }

    if (closestDrop) {
      this.droppedWeapons = this.droppedWeapons.filter((d) => d.uid !== closestDrop!.uid);
      const inst: WeaponInstance = {
        uid: closestDrop.uid,
        weaponId: closestDrop.weaponId,
        ammo: closestDrop.ammo,
        maxAmmo: closestDrop.maxAmmo,
        reloading: false,
        reloadTimer: 0,
        cooldown: 0.1,
        boomerangOut: false,
      };
      this.equipPickedWeapon(p, inst);
      this.emit({
        type: 'pickup',
        x: p.x,
        y: p.y + 1.0,
        z: p.z,
        actorId: p.id,
        weaponId: inst.weaponId,
      });
    }
  }

  private equipPickedWeapon(p: PlayerState, inst: WeaponInstance): void {
    // Fill empty slot first, otherwise drop current active slot weapon to swap (never duplicate!)
    if (!p.slots[0]) {
      p.slots[0] = inst;
      p.activeSlot = 0;
    } else if (!p.slots[1]) {
      p.slots[1] = inst;
      p.activeSlot = 1;
    } else {
      const old = p.slots[p.activeSlot]!;
      this.spawnDroppedWeapon(old.weaponId, p.x, p.y + 1.2, p.z, -p.facing * 3.5, 5.5, 0, {
        uid: old.uid,
        ammo: old.ammo,
        pickupCooldown: 0.55,
      });
      p.slots[p.activeSlot] = inst;
    }
    p.charging = false;
    p.chargeRatio = 0;
  }

  private dropEnemyWeapon(
    victim: PlayerState,
    vx: number,
    vy: number,
    vz: number,
    attackerId: string | null
  ): void {
    const w = victim.slots[victim.activeSlot];
    if (!w) return;
    victim.slots[victim.activeSlot] = null;
    if (victim.slots[victim.activeSlot === 0 ? 1 : 0]) {
      victim.activeSlot = victim.activeSlot === 0 ? 1 : 0;
    }
    this.spawnDroppedWeapon(w.weaponId, victim.x, victim.y + 1.3, victim.z, vx, vy, vz, {
      uid: w.uid,
      ammo: w.ammo,
      pickupCooldown: 0.4,
    });
    this.emit({
      type: 'disarm',
      x: victim.x,
      y: victim.y + 1.4,
      z: victim.z,
      actorId: attackerId ?? undefined,
      targetId: victim.id,
      weaponId: w.weaponId,
      label: 'DISARMED!',
      color: '#fb7185',
    });
  }

  private throwActiveWeapon(p: PlayerState): void {
    const w = p.slots[p.activeSlot];
    if (!w) return;
    p.slots[p.activeSlot] = null;
    if (p.slots[p.activeSlot === 0 ? 1 : 0]) {
      p.activeSlot = p.activeSlot === 0 ? 1 : 0;
    }
    const speed = 24;
    this.spawnDroppedWeapon(
      w.weaponId,
      p.x + p.aimDirX * 0.9,
      p.y + 1.25 + p.aimDirY * 0.5,
      p.z,
      p.aimDirX * speed,
      p.aimDirY * speed + 3.2,
      p.dimMode === '3D' ? p.aimDirZ * speed : 0,
      {
        uid: w.uid,
        ammo: w.ammo,
        thrownById: p.id,
        isThrown: true,
        isBoomerang: w.weaponId === 'BOOMERANG_GUN',
        pickupCooldown: 0.35,
      }
    );
    this.emit({
      type: 'throw',
      x: p.x,
      y: p.y + 1.2,
      z: p.z,
      actorId: p.id,
      weaponId: w.weaponId,
    });
  }

  private fireWeapon(p: PlayerState, w: WeaponInstance, chargeRatio: number): void {
    const def = WEAPONS[w.weaponId];
    w.cooldown = 1 / def.fireRate;
    w.ammo = Math.max(0, w.ammo - 1);
    p.recoilOffset = Math.min(0.65, def.recoil);
    p.muzzleFlashTimer = 0.08;

    // Slight physical kickback
    p.vx -= p.aimDirX * def.recoil * 3.8;
    p.vy -= Math.max(-2, Math.min(2, p.aimDirY * def.recoil * 2.2));

    const muzzleX = p.x + p.aimDirX * 1.15;
    const muzzleY = p.y + (p.crouching ? 0.85 : 1.28) + p.aimDirY * 0.55;
    const muzzleZ = p.z + (p.dimMode === '3D' ? p.aimDirZ * 0.8 : 0);

    // Special Weapon: BOOMERANG GUN throws itself and returns!
    if (w.weaponId === 'BOOMERANG_GUN') {
      w.boomerangOut = true;
      this.spawnDroppedWeapon(
        'BOOMERANG_GUN',
        muzzleX,
        muzzleY,
        muzzleZ,
        p.aimDirX * def.projectileSpeed,
        p.aimDirY * def.projectileSpeed + 1.2,
        p.dimMode === '3D' ? p.aimDirZ * def.projectileSpeed : 0,
        {
          uid: w.uid,
          ammo: 1,
          thrownById: p.id,
          isThrown: true,
          isBoomerang: true,
          pickupCooldown: 0.2,
        }
      );
      this.emit({ type: 'shot', x: muzzleX, y: muzzleY, z: muzzleZ, weaponId: w.weaponId, color: def.color, actorId: p.id });
      return;
    }

    // Special Weapon: GRAPPLE GUN fires instant tether ray
    if (w.weaponId === 'GRAPPLE_GUN') {
      this.fireGrapple(p, muzzleX, muzzleY, muzzleZ, def.range);
      this.emit({ type: 'grapple', x: muzzleX, y: muzzleY, z: muzzleZ, weaponId: w.weaponId, color: def.color, actorId: p.id });
      return;
    }

    // Portal color alternation
    let portalColor: 'blue' | 'orange' | undefined;
    if (w.weaponId === 'PORTAL_GUN') {
      const existingBlue = this.portals.some((pt) => pt.ownerId === p.id && pt.color === 'blue');
      const existingOrange = this.portals.some((pt) => pt.ownerId === p.id && pt.color === 'orange');
      portalColor = !existingBlue || existingOrange ? 'blue' : 'orange';
    }

    for (let i = 0; i < def.pellets; i++) {
      const spreadAngle = (Math.random() - 0.5) * def.spread * 2;
      const baseAngle = Math.atan2(p.aimDirY, p.aimDirX) + spreadAngle;
      const speed = def.projectileSpeed * (def.chargeTime > 0 ? 0.65 + 0.55 * chargeRatio : 1);
      const dmg = Math.round(def.damage * (def.chargeTime > 0 ? 0.45 + 0.85 * chargeRatio : 1));
      const vx = Math.cos(baseAngle) * speed;
      const vy = Math.sin(baseAngle) * speed;
      const vz = p.dimMode === '3D' ? p.aimDirZ * speed * 0.85 + (Math.random() - 0.5) * def.spread * 12 : 0;

      this.projectiles.push({
        id: nextUid('prj'),
        ownerId: p.id,
        weaponId: w.weaponId,
        x: muzzleX,
        y: muzzleY,
        z: muzzleZ,
        vx,
        vy,
        vz,
        prevX: muzzleX,
        prevY: muzzleY,
        prevZ: muzzleZ,
        damage: dmg,
        knockback: def.knockback,
        life: def.range / speed,
        maxLife: def.range / speed,
        pierceLeft: def.pierce,
        ricochetLeft: def.ricochet,
        hitIds: [],
        color: portalColor === 'blue' ? '#38bdf8' : portalColor === 'orange' ? '#fb923c' : def.color,
        hex: portalColor === 'blue' ? 0x38bdf8 : portalColor === 'orange' ? 0xfb923c : def.hex,
        crossDim: w.weaponId === 'DIMENSION_RIFLE',
        portalColor,
        isRail: w.weaponId === 'RAILGUN',
        isHeavy: w.weaponId === 'SNIPER' || w.weaponId === 'RAILGUN' || w.weaponId === 'SHOTGUN',
        ownerDim: p.dimMode,
        curvePhase: 0,
      });
    }

    this.emit({
      type: 'shot',
      x: muzzleX,
      y: muzzleY,
      z: muzzleZ,
      nx: p.aimDirX,
      ny: p.aimDirY,
      nz: p.aimDirZ,
      weaponId: w.weaponId,
      color: def.color,
      actorId: p.id,
    });
  }

  private fireGrapple(p: PlayerState, ox: number, oy: number, oz: number, maxRange: number): void {
    // Raymarch against enemies, dropped weapons, then terrain boxes
    const step = 0.55;
    for (let d = step; d <= maxRange; d += step) {
      const rx = ox + p.aimDirX * d;
      const ry = oy + p.aimDirY * d;
      const rz = oz + (p.dimMode === '3D' ? p.aimDirZ * d : 0);

      // Pull enemy player toward shooter
      for (const other of this.players) {
        if (other.id === p.id || !other.alive) continue;
        if (Math.hypot(other.x - rx, other.y + 1.0 - ry, other.z - rz) < 1.15) {
          const pullX = p.x - other.x;
          const pullY = p.y + 1.0 - other.y;
          const len = Math.hypot(pullX, pullY) || 1;
          other.vx = (pullX / len) * 18;
          other.vy = (pullY / len) * 11 + 4;
          other.stunTimer = 0.35;
          this.applyDamage(other, 16, p.id, 'GRAPPLE GUN', pullX / len, 0.3, 0, false);
          p.grappleActive = true;
          p.grappleKind = 'player';
          p.grappleTargetX = other.x;
          p.grappleTargetY = other.y + 1.0;
          p.grappleTargetZ = other.z;
          return;
        }
      }

      // Pull dropped weapon directly to player
      for (const dw of this.droppedWeapons) {
        if (Math.hypot(dw.x - rx, dw.y - ry, dw.z - rz) < 1.1) {
          this.droppedWeapons = this.droppedWeapons.filter((x) => x.uid !== dw.uid);
          this.equipPickedWeapon(p, {
            uid: dw.uid,
            weaponId: dw.weaponId,
            ammo: dw.ammo,
            maxAmmo: dw.maxAmmo,
            reloading: false,
            reloadTimer: 0,
            cooldown: 0.1,
          });
          this.emit({ type: 'steal', x: dw.x, y: dw.y, z: dw.z, actorId: p.id, label: 'GRAPPLE GRAB!', color: '#14b8a6' });
          return;
        }
      }

      // Zip player to terrain
      for (const b of this.boxes) {
        if (b.destroyed) continue;
        if (
          rx >= b.x - b.w * 0.5 &&
          rx <= b.x + b.w * 0.5 &&
          ry >= b.y - b.h * 0.5 &&
          ry <= b.y + b.h * 0.5 &&
          rz >= b.z - b.d * 0.5 &&
          rz <= b.z + b.d * 0.5
        ) {
          p.grappleActive = true;
          p.grappleKind = 'terrain';
          p.grappleTargetX = rx;
          p.grappleTargetY = ry;
          p.grappleTargetZ = p.dimMode === '3D' ? rz : 0;
          return;
        }
      }
    }
  }

  private placePortal(ownerId: string, color: 'blue' | 'orange', x: number, y: number, z: number, nx: number, ny: number): void {
    // Replace existing portal of same owner & color
    this.portals = this.portals.filter((pt) => !(pt.ownerId === ownerId && pt.color === color));
    const newId = nextUid('prt');
    const other = this.portals.find((pt) => pt.ownerId === ownerId && pt.color !== color);
    const node: PortalNode = {
      id: newId,
      ownerId,
      color,
      x,
      y,
      z: Math.abs(z) < 0.8 ? 0 : z,
      normalX: nx,
      normalY: ny,
      linkedId: other ? other.id : null,
    };
    if (other) other.linkedId = newId;
    this.portals.push(node);
    this.emit({ type: 'portal', x, y, z: node.z, color: color === 'blue' ? '#38bdf8' : '#fb923c', actorId: ownerId });
  }

  private checkPortalTeleportPlayer(p: PlayerState): void {
    if (p.portalCooldown > 0) return;
    for (const pt of this.portals) {
      if (!pt.linkedId) continue;
      if (Math.hypot(p.x - pt.x, p.y + 1.0 - pt.y, p.z - pt.z) < 1.3) {
        const dest = this.portals.find((x) => x.id === pt.linkedId);
        if (!dest) continue;
        p.x = dest.x + dest.normalX * 1.6;
        p.y = Math.max(0.2, dest.y - 0.5 + dest.normalY * 1.0);
        p.z = p.dimMode === '3D' ? dest.z : 0;
        p.vx += dest.normalX * 6;
        p.vy = Math.max(p.vy, 5);
        p.portalCooldown = 0.65;
        p.afterimageTimer = 0.45;
        this.emit({ type: 'portal', x: dest.x, y: dest.y, z: dest.z, actorId: p.id, color: dest.color === 'blue' ? '#38bdf8' : '#fb923c' });
        break;
      }
    }
  }

  private updateProjectiles(dt: number): void {
    const alive: Projectile[] = [];

    for (const pr of this.projectiles) {
      pr.life -= dt;
      if (pr.life <= 0) continue;

      pr.prevX = pr.x;
      pr.prevY = pr.y;
      pr.prevZ = pr.z;

      // Special: DIMENSION RIFLE curves across 2D <-> 3D seeking nearest target!
      if (pr.crossDim) {
        pr.curvePhase += dt * 11;
        let target: PlayerState | null = null;
        let bestDist = 18;
        for (const other of this.players) {
          if (other.id === pr.ownerId || !other.alive) continue;
          const d = Math.hypot(other.x - pr.x, other.y + 1.0 - pr.y, other.z - pr.z);
          if (d < bestDist) {
            bestDist = d;
            target = other;
          }
        }
        if (target) {
          const speed = Math.hypot(pr.vx, pr.vy, pr.vz) || 32;
          const tx = target.x - pr.x;
          const ty = target.y + 1.0 - pr.y;
          const tz = target.z - pr.z;
          const tl = Math.hypot(tx, ty, tz) || 1;
          pr.vx += ((tx / tl) * speed - pr.vx) * dt * 4.5;
          pr.vy += ((ty / tl) * speed - pr.vy) * dt * 4.5;
          pr.vz += ((tz / tl) * speed - pr.vz) * dt * 6.5;
        } else {
          pr.vz += Math.sin(pr.curvePhase) * 14 * dt;
        }
      }

      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.z += pr.vz * dt;

      // Portal teleport for bullets
      if (!pr.portalUsed) {
        for (const pt of this.portals) {
          if (!pt.linkedId) continue;
          if (Math.hypot(pr.x - pt.x, pr.y - pt.y, pr.z - pt.z) < 1.2) {
            const dest = this.portals.find((x) => x.id === pt.linkedId);
            if (dest) {
              const spd = Math.hypot(pr.vx, pr.vy, pr.vz);
              pr.x = dest.x + dest.normalX * 1.1;
              pr.y = dest.y + dest.normalY * 1.1;
              pr.z = dest.z;
              pr.vx = dest.normalX * spd;
              pr.vy = dest.normalY * spd;
              pr.portalUsed = true;
              break;
            }
          }
        }
      }

      // Terrain hit check
      let hitWall = false;
      for (const b of this.boxes) {
        if (b.destroyed) continue;
        const bx0 = b.x - b.w * 0.5;
        const bx1 = b.x + b.w * 0.5;
        const by0 = b.y - b.h * 0.5;
        const by1 = b.y + b.h * 0.5;
        const bz0 = b.z - b.d * 0.5;
        const bz1 = b.z + b.d * 0.5;

        if (pr.x >= bx0 && pr.x <= bx1 && pr.y >= by0 && pr.y <= by1 && pr.z >= bz0 && pr.z <= bz1) {
          // Portal Gun creates portal at hit point
          if (pr.portalColor) {
            const dxLeft = Math.abs(pr.x - bx0);
            const dxRight = Math.abs(pr.x - bx1);
            const dyBot = Math.abs(pr.y - by0);
            const dyTop = Math.abs(pr.y - by1);
            const minD = Math.min(dxLeft, dxRight, dyBot, dyTop);
            let nx = 0;
            let ny = 1;
            if (minD === dxLeft) { nx = -1; ny = 0; }
            else if (minD === dxRight) { nx = 1; ny = 0; }
            else if (minD === dyBot) { nx = 0; ny = -1; }
            this.placePortal(pr.ownerId, pr.portalColor, pr.x + nx * 0.5, pr.y + ny * 0.5, pr.z, nx, ny);
            hitWall = true;
            break;
          }

          // Destructible object damage
          if (b.kind === 'destructible') {
            b.hp = (b.hp ?? 35) - pr.damage;
            if (b.hp <= 0) {
              b.destroyed = true;
              b.respawnTimer = 18;
              this.emit({ type: 'crate_break', x: b.x, y: b.y, z: b.z, color: b.color });
              // Drop random weapon from broken crate!
              if (Math.random() < 0.65) {
                const rw = WEAPON_LIST[Math.floor(Math.random() * WEAPON_LIST.length)];
                this.spawnDroppedWeapon(rw, b.x, b.y + 0.5, b.z, (Math.random() - 0.5) * 4, 5, 0, { pickupCooldown: 0.1 });
              }
            }
            if (pr.isRail && pr.pierceLeft > 0) {
              pr.pierceLeft--;
              continue;
            }
            hitWall = true;
            break;
          }

          // Railgun pierces thin paper walls!
          if (pr.isRail && (b.kind === 'paper_wall' || b.kind === 'paper_gap_wall') && pr.pierceLeft > 0) {
            pr.pierceLeft--;
            continue;
          }

          // Ricochet (REVOLVER)
          if (pr.ricochetLeft > 0) {
            pr.ricochetLeft--;
            const dxLeft = Math.abs(pr.x - bx0);
            const dxRight = Math.abs(pr.x - bx1);
            const dyBot = Math.abs(pr.y - by0);
            const dyTop = Math.abs(pr.y - by1);
            const minD = Math.min(dxLeft, dxRight, dyBot, dyTop);
            if (minD === dxLeft || minD === dxRight) pr.vx = -pr.vx;
            else pr.vy = -pr.vy;
            pr.x = pr.prevX + pr.vx * dt * 0.5;
            pr.y = pr.prevY + pr.vy * dt * 0.5;
            this.emit({ type: 'bounce', x: pr.x, y: pr.y, z: pr.z, color: pr.color });
            break;
          }

          this.emit({ type: 'hit', x: pr.x, y: pr.y, z: pr.z, color: pr.color, weaponId: pr.weaponId });
          hitWall = true;
          break;
        }
      }
      if (hitWall) continue;

      // Player hit check (shared 2D/3D coordinates — Dimension Rifle can cross planes!)
      let consumed = false;
      for (const target of this.players) {
        if (!target.alive || target.id === pr.ownerId || pr.hitIds.includes(target.id)) continue;

        const zHalf = target.paperFlatten ? CONSTANTS.PLAYER_FLATTEN_Z : 0.65;
        const zTolerance = pr.crossDim ? 6.5 : zHalf + 0.5;
        const h = target.crouching ? CONSTANTS.PLAYER_CROUCH_HEIGHT : CONSTANTS.PLAYER_HEIGHT;

        const distZ = Math.abs(pr.z - target.z);
        const insideXY =
          pr.x >= target.x - CONSTANTS.PLAYER_RADIUS - 0.25 &&
          pr.x <= target.x + CONSTANTS.PLAYER_RADIUS + 0.25 &&
          pr.y >= target.y - 0.1 &&
          pr.y <= target.y + h + 0.15;

        if (insideXY && distZ <= zTolerance) {
          // Parry deflection!
          if (target.parryTimer > 0) {
            pr.ownerId = target.id;
            pr.vx = -pr.vx * 1.1;
            pr.vy = -pr.vy * 1.1;
            pr.vz = -pr.vz;
            this.emit({
              type: 'parry',
              x: target.x,
              y: target.y + 1.1,
              z: target.z,
              actorId: target.id,
              label: 'DEFLECT!',
              color: '#facc15',
            });
            break;
          }

          pr.hitIds.push(target.id);
          const owner = this.players.find((pl) => pl.id === pr.ownerId);
          let dmg = pr.damage;
          let tag: string | undefined;

          // Paper Flatten weakness against side/2D attacks!
          if (target.paperFlatten && pr.ownerDim === '2D') {
            dmg = Math.round(dmg * 1.35);
          }

          // BACKSIDE ATTACK bonus & stagger!
          if (owner && owner.backsideBuffTimer > 0) {
            const behind =
              (target.facing > 0 && owner.x < target.x) ||
              (target.facing < 0 && owner.x > target.x);
            if (behind) {
              dmg = Math.round(dmg * 1.5);
              target.stunTimer = Math.max(target.stunTimer, 0.7);
              owner.backsideBuffTimer = 0;
              tag = 'BACKSIDE';
              this.emit({
                type: 'backside',
                x: target.x,
                y: target.y + 1.6,
                z: target.z,
                actorId: owner.id,
                targetId: target.id,
                label: 'BACKSIDE ATTACK!',
                color: '#c084fc',
              });
            }
          }

          if (pr.isRail && !tag) tag = 'RAIL';

          const spLen = Math.hypot(pr.vx, pr.vy, pr.vz) || 1;
          this.applyDamage(
            target,
            dmg,
            pr.ownerId,
            WEAPONS[pr.weaponId].name,
            pr.vx / spLen,
            pr.vy / spLen,
            pr.vz / spLen,
            Boolean(pr.isHeavy && dmg >= 28),
            tag,
            pr.knockback
          );

          // Weapon Steal Method #4: Shooting enemy's gun arm / while reloading can knock weapon loose!
          if (target.alive && target.slots[target.activeSlot]) {
            const tw = target.slots[target.activeSlot]!;
            const hitWeaponHeight = pr.y >= target.y + 0.9 && pr.y <= target.y + 1.45;
            if (hitWeaponHeight && (tw.reloading || target.poise < 40) && Math.random() < 0.32) {
              this.dropEnemyWeapon(target, (pr.vx / spLen) * 7, 6.5, 0, pr.ownerId);
            }
          }

          if (pr.pierceLeft > 0) {
            pr.pierceLeft--;
          } else {
            consumed = true;
            break;
          }
        }
      }

      if (!consumed) alive.push(pr);
    }

    this.projectiles = alive;
  }

  private updateDroppedWeapons(dt: number): void {
    const kept: DroppedWeapon[] = [];

    for (const dw of this.droppedWeapons) {
      dw.lifetime -= dt;
      dw.pickupCooldown = Math.max(0, dw.pickupCooldown - dt);
      if (dw.lifetime <= 0 && !dw.isBoomerang) continue;

      // Boomerang auto-return logic
      if (dw.isBoomerang) {
        dw.boomerangTimer += dt;
        const owner = this.players.find((p) => p.id === dw.thrownById && p.alive);
        if (dw.boomerangTimer >= 0.42 || !owner) {
          dw.boomerangReturn = true;
        }
        if (dw.boomerangReturn && owner) {
          const dx = owner.x - dw.x;
          const dy = owner.y + 1.15 - dw.y;
          const dz = owner.z - dw.z;
          const dist = Math.hypot(dx, dy, dz) || 1;
          const retSpeed = 30;
          dw.vx = (dx / dist) * retSpeed;
          dw.vy = (dy / dist) * retSpeed;
          dw.vz = (dz / dist) * retSpeed;
          if (dist < 1.35) {
            // Return directly to owner's hand!
            const slotIdx = owner.slots.findIndex((s) => s && s.uid === dw.uid);
            if (slotIdx !== -1) {
              owner.slots[slotIdx]!.boomerangOut = false;
              owner.slots[slotIdx]!.ammo = 1;
            } else {
              this.equipPickedWeapon(owner, {
                uid: dw.uid,
                weaponId: dw.weaponId,
                ammo: 1,
                maxAmmo: 1,
                reloading: false,
                reloadTimer: 0,
                cooldown: 0.15,
                boomerangOut: false,
              });
            }
            continue;
          }
        }
      } else {
        dw.vy += CONSTANTS.GRAVITY * dt * (dw.isThrown ? 0.65 : 0.85);
      }

      dw.x += dw.vx * dt;
      dw.y += dw.vy * dt;
      dw.z += dw.vz * dt;
      if (!dw.grounded) {
        dw.rotZ += dw.vRotZ * dt;
      }

      // Check weapon throw / boomerang hitting enemy (Steal Method #5: Throw Disarm!)
      if (dw.isThrown) {
        for (const target of this.players) {
          if (!target.alive || target.id === dw.thrownById) continue;
          const dist = Math.hypot(target.x - dw.x, target.y + 1.0 - dw.y, target.z - dw.z);
          if (dist < 1.25) {
            const dirX = dw.vx >= 0 ? 1 : -1;
            this.applyDamage(
              target,
              dw.isBoomerang ? 32 : 26,
              dw.thrownById,
              dw.isBoomerang ? 'BOOMERANG GUN' : 'WEAPON THROW',
              dirX,
              0.3,
              0,
              false,
              'THROW'
            );
            if (target.slots[target.activeSlot]) {
              this.dropEnemyWeapon(target, dirX * 7, 7, 0, dw.thrownById);
            }
            if (!dw.isBoomerang) {
              dw.isThrown = false;
              dw.vx = -dw.vx * 0.25;
              dw.vy = 4.5;
            } else {
              dw.boomerangReturn = true;
            }
            break;
          }
        }
      }

      // Floor/wall bounce
      dw.grounded = false;
      for (const b of this.boxes) {
        if (b.destroyed) continue;
        const bx0 = b.x - b.w * 0.5;
        const bx1 = b.x + b.w * 0.5;
        const by0 = b.y - b.h * 0.5;
        const by1 = b.y + b.h * 0.5;
        const bz0 = b.z - b.d * 0.5;
        const bz1 = b.z + b.d * 0.5;

        if (dw.x >= bx0 && dw.x <= bx1 && dw.y >= by0 && dw.y <= by1 && dw.z >= bz0 && dw.z <= bz1) {
          if (dw.isBoomerang) {
            dw.boomerangReturn = true;
          } else if (dw.vy <= 0 && dw.y >= by1 - 0.8) {
            dw.y = by1 + 0.28;
            dw.vy = -dw.vy * 0.35;
            if (Math.abs(dw.vy) < 1.5) dw.vy = 0;
            dw.vx *= 0.72;
            dw.vz *= 0.72;
            dw.vRotZ *= 0.6;
            dw.isThrown = false;
            dw.grounded = true;
          } else {
            dw.vx = -dw.vx * 0.4;
            dw.vz = -dw.vz * 0.4;
            dw.isThrown = false;
          }
        }
      }

      // Auto-pickup if player walks directly over non-thrown weapon with an empty slot
      if (!dw.isThrown && !dw.isBoomerang && dw.pickupCooldown <= 0) {
        let picked = false;
        for (const p of this.players) {
          if (!p.alive || (p.slots[0] && p.slots[1])) continue;
          if (Math.hypot(p.x - dw.x, p.y + 0.6 - dw.y, p.z - dw.z) < 1.35) {
            this.equipPickedWeapon(p, {
              uid: dw.uid,
              weaponId: dw.weaponId,
              ammo: dw.ammo,
              maxAmmo: dw.maxAmmo,
              reloading: false,
              reloadTimer: 0,
              cooldown: 0.1,
            });
            this.emit({ type: 'pickup', x: p.x, y: p.y + 1, z: p.z, actorId: p.id, weaponId: dw.weaponId });
            picked = true;
            break;
          }
        }
        if (picked) continue;
      }

      if (dw.y > -12) kept.push(dw);
    }

    this.droppedWeapons = kept;
  }

  private applyDamage(
    target: PlayerState,
    amount: number,
    attackerId: string | null,
    weaponName: string,
    dirX: number,
    dirY: number,
    dirZ: number,
    triggerRagdoll: boolean,
    tag?: string,
    knockbackScale = 6.0
  ): void {
    if (!target.alive || target.invulnTimer > 0) return;

    target.hp = Math.max(0, target.hp - amount);
    target.hitFlashTimer = 0.18;
    target.poise = Math.max(0, target.poise - amount * 1.4);
    target.vx += dirX * knockbackScale;
    target.vy += Math.max(2.5, dirY * knockbackScale * 0.7);
    if (target.dimMode === '3D') target.vz += dirZ * knockbackScale * 0.6;
    target.lastAttackerId = attackerId;
    target.lastWeaponName = weaponName;

    if (triggerRagdoll && target.hp > 0) {
      target.ragdollTimer = 0.55;
      target.ragdollSeed = Math.random() * 100;
    }

    this.emit({
      type: 'hit',
      x: target.x,
      y: target.y + 1.15,
      z: target.z,
      actorId: attackerId ?? undefined,
      targetId: target.id,
      damage: amount,
      color: '#f87171',
    });

    if (target.hp <= 0) {
      target.alive = false;
      target.deaths++;
      target.respawnTimer = CONSTANTS.RESPAWN_TIME;
      target.ragdollTimer = CONSTANTS.RAGDOLL_KO_TIME;
      target.ragdollSeed = Math.random() * 100;
      target.vx = dirX * Math.max(10, knockbackScale * 1.3);
      target.vy = 10.5;
      target.vz = target.dimMode === '3D' ? dirZ * 6 : (Math.random() - 0.5) * 4;
      target.charging = false;
      target.grappleActive = false;

      // Drop active weapon on KO so others can grab it!
      if (target.slots[target.activeSlot]) {
        const w = target.slots[target.activeSlot]!;
        target.slots[target.activeSlot] = null;
        this.spawnDroppedWeapon(w.weaponId, target.x, target.y + 1.3, target.z, -dirX * 3.5, 7.5, (Math.random() - 0.5) * 2, {
          uid: w.uid,
          ammo: w.ammo,
          pickupCooldown: 0.25,
        });
      }

      const killer = this.players.find((p) => p.id === attackerId);
      if (killer && killer.id !== target.id) {
        killer.ko++;
      }

      this.killLog.push({
        id: nextUid('kl'),
        killerName: killer && killer.id !== target.id ? killer.name : 'ARENA',
        victimName: target.name,
        weaponName,
        tag,
        timestamp: Date.now(),
        killerColor: killer ? killer.color : '#94a3b8',
        victimColor: target.color,
      });

      this.emit({
        type: 'ko',
        x: target.x,
        y: target.y + 1.2,
        z: target.z,
        actorId: attackerId ?? undefined,
        targetId: target.id,
        color: target.color,
        label: tag ? `KO · ${tag}` : 'KO!',
      });
    }
  }

  private computeBotInput(bot: PlayerState, dt: number): PlayerInput {
    const inp = createEmptyInput();
    if (!bot.alive) return inp;

    const diff = bot.botDifficulty ?? 'NORMAL';
    const aimAccuracy = diff === 'HARD' ? 0.96 : diff === 'NORMAL' ? 0.78 : 0.52;
    const shiftRate = diff === 'HARD' ? 2.4 : diff === 'NORMAL' ? 4.2 : 7.0;

    // Pick nearest alive enemy
    let target: PlayerState | null = null;
    let bestDist = Infinity;
    for (const other of this.players) {
      if (other.id === bot.id || !other.alive) continue;
      const d = Math.hypot(other.x - bot.x, other.y - bot.y, other.z - bot.z);
      if (d < bestDist) {
        bestDist = d;
        target = other;
      }
    }

    bot.botThinkTimer = (bot.botThinkTimer ?? 0) - dt;
    bot.botWantShiftTimer = (bot.botWantShiftTimer ?? 2) - dt;

    if (bot.botThinkTimer <= 0) {
      bot.botThinkTimer = 0.5 + Math.random() * 0.7;
      bot.botStrafeDir = Math.random() > 0.45 ? 1 : -1;
    }

    if (!target) {
      inp.moveX = bot.botStrafeDir ?? 1;
      return inp;
    }

    const dx = target.x - bot.x;
    const dy = target.y + 1.0 - (bot.y + 1.15);
    const dz = target.z - bot.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const jitter = (1 - aimAccuracy) * 0.25;

    inp.aimX = dx / dist + (Math.random() - 0.5) * jitter;
    inp.aimY = dy / dist + (Math.random() - 0.5) * jitter;
    inp.aimZ = bot.dimMode === '3D' ? dz / dist : 0;
    inp.aimAngle = Math.atan2(inp.aimY, inp.aimX);

    const activeWpn = this.getActiveWeapon(bot);

    // If unarmed, run toward nearest weapon or enemy to steal!
    if (!activeWpn) {
      let nearestDrop: DroppedWeapon | null = null;
      let nd = 12;
      for (const dw of this.droppedWeapons) {
        if (dw.pickupCooldown > 0) continue;
        const dd = Math.hypot(dw.x - bot.x, dw.y - bot.y);
        if (dd < nd) {
          nd = dd;
          nearestDrop = dw;
        }
      }
      if (nearestDrop) {
        inp.moveX = Math.sign(nearestDrop.x - bot.x);
        if (nearestDrop.y > bot.y + 1.2 && bot.grounded) inp.jumpPressed = true;
        if (nd < 2.2) inp.interactPressed = true;
      } else {
        inp.moveX = Math.sign(dx);
        if (bestDist < 2.8) inp.interactPressed = true;
        else if (bestDist < 2.4) inp.shootPressed = true;
      }
      return inp;
    }

    // Active combat spacing
    const idealDist = activeWpn.weaponId === 'SHOTGUN' ? 6.5 : activeWpn.weaponId === 'SNIPER' ? 18 : 11;
    if (bestDist > idealDist + 2.5) {
      inp.moveX = Math.sign(dx);
    } else if (bestDist < idealDist - 2.5) {
      inp.moveX = -Math.sign(dx) * 0.8;
    } else {
      inp.moveX = (bot.botStrafeDir ?? 1) * 0.65;
    }

    // Stay on stage in Fractured Space
    if (this.mapId === 'fractured_space' && Math.abs(bot.x) > 23) {
      inp.moveX = -Math.sign(bot.x);
    }

    // Jump occasionally or to reach higher target
    if ((dy > 2.2 && bot.grounded) || Math.random() < (diff === 'HARD' ? 0.025 : 0.012)) {
      inp.jumpPressed = true;
    }
    if (Math.random() < 0.008) inp.dashPressed = true;

    // CPU DIMENSION SHIFT Flanking!
    if (bot.dimMode === '2D' && bot.dimCooldown <= 0 && bot.botWantShiftTimer <= 0) {
      inp.shiftPressed = true;
      bot.botWantShiftTimer = shiftRate + Math.random() * 3.5;
    } else if (bot.dimMode === '3D') {
      // Flank behind the target in Z and X!
      const behindX = target.x - target.facing * 2.2;
      inp.moveX = Math.max(-1, Math.min(1, (behindX - bot.x) * 0.8));
      inp.moveZ = bot.z > -2.5 ? -0.9 : 0.9;
      if (this.mapId === 'paper_city' && Math.abs(Math.abs(bot.x) - 7) < 2.2) {
        inp.flattenHeld = true;
      }
      // Return to 2D once behind enemy or close for Dimension Crush!
      if ((Math.abs(bot.x - behindX) < 1.8 && bot.dimTimer < 3.6) || (bestDist < 3.2 && bot.dimTimer < 2.8)) {
        inp.shiftPressed = true;
      }
    }

    // Close-range steal attempt
    if (bestDist < 2.8 && target.slots[target.activeSlot] && Math.random() < 0.04) {
      inp.interactPressed = true;
    }

    // Reload if empty
    if (activeWpn.ammo <= 0 && !activeWpn.reloading) {
      inp.reloadPressed = true;
    }

    // Fire when facing / within range
    const wDef = WEAPONS[activeWpn.weaponId];
    const inRange = bestDist <= wDef.range * 0.9;
    if (inRange && !activeWpn.reloading) {
      if (wDef.chargeTime > 0) {
        if (bot.chargeRatio < 0.72) inp.shootHeld = true;
        else inp.shootReleased = true;
      } else {
        inp.shootHeld = true;
        inp.shootPressed = Math.random() < (diff === 'HARD' ? 0.55 : diff === 'NORMAL' ? 0.35 : 0.18);
      }
    }

    return inp;
  }

  public getSnapshot(clearEvents = true): SimulationSnapshot {
    const snap: SimulationSnapshot = {
      tick: this.tick,
      timeRemaining: this.timeRemaining,
      elapsed: this.elapsed,
      phase: this.phase,
      mapId: this.mapId,
      players: this.players.map((p) => ({
        ...p,
        slots: [
          p.slots[0] ? { ...p.slots[0] } : null,
          p.slots[1] ? { ...p.slots[1] } : null,
        ],
      })),
      droppedWeapons: this.droppedWeapons.map((d) => ({ ...d })),
      projectiles: this.projectiles.map((pr) => ({ ...pr, hitIds: [...pr.hitIds] })),
      portals: this.portals.map((pt) => ({ ...pt })),
      boxes: this.boxes.map((b) => ({ ...b })),
      killLog: [...this.killLog],
      events: [...this.events],
    };
    if (clearEvents) this.events = [];
    return snap;
  }
}
