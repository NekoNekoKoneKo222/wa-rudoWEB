import {
  BTN_DASH,
  BTN_DIVE,
  BTN_DOWN,
  BTN_GRAB,
  BTN_HEAVY,
  BTN_JUMP,
  BTN_LIGHT,
  BTN_REEL_IN,
  BTN_REEL_OUT,
  BTN_ROPE,
  BTN_SHOOT,
  BTN_SLAM,
  BTN_SPECIAL,
  BTN_SURF,
  BTN_TECH,
  BTN_THROW,
  DEFAULT_SETTINGS,
  Difficulty,
  FIXED_DT,
  GameModeId,
  HudSnapshot,
  INK_TYPES,
  InkType,
  InputPacket,
  LobbyMember,
  MapId,
  MatchSummary,
  NetSimConfig,
  PlayerState,
  QUALITY_PRESETS,
  QualityTier,
  RoomConfig,
  ScreenId,
  SettingsState,
  SimEvent,
  Team,
  WeaponId,
  WEAPONS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../shared/types';
import { createPlayerSim, PaintPhysicsWorld } from '../shared/physics';
import { generateBotInput } from '../shared/ai';
import { DecodedGimmickState, DecodedWorldSnapshot } from '../shared/protocol';
import { PX_PER_METER, RAGDOLL_GRAB_CONFIG } from '../shared/v11config';
import { PaintRenderer } from './renderer';
import { SoundEngine } from './audio';
import { GameNetworkClient } from './network';

interface RemoteInterpEntry {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  alpha: number;
  targetAim: number;
}

export class PaintGameEngine {
  canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  world: PaintPhysicsWorld;
  renderer: PaintRenderer;
  audio: SoundEngine;
  net: GameNetworkClient;

  screen: ScreenId = ScreenId.TITLE;
  settings: SettingsState;
  isOnline = false;
  playerName = 'INK_PILOT';
  localId = 'local_0';
  localWeapon: WeaponId = WeaponId.PAINT_PISTOL;
  localInk: InkType = InkType.NORMAL;
  localTeam: Team = Team.ORANGE;
  config: RoomConfig = {
    mode: GameModeId.TURF_PHYSICS,
    map: MapId.PAINT_FACTORY,
    botDifficulty: Difficulty.NORMAL,
    botCount: 2,
  };
  lobbyMembers: LobbyMember[] = [];
  summary: MatchSummary | null = null;
  errorToast = '';

  // Loop & perf state
  private rafId = 0;
  private lastFrameMs = 0;
  private accumulator = 0;
  private hudEmitTimer = 0;
  private fpsAccum = 0;
  private fpsFrames = 0;
  fps = 60;
  private adaptiveQuality: QualityTier = QualityTier.HIGH;
  private viewportScale = 1;
  private viewportOffX = 0;
  private viewportOffY = 0;
  private hitstopTimer = 0;

  // Input state
  private keys = new Set<string>();
  private mouseButtons = 0;
  private mouseWorldX = WORLD_WIDTH * 0.6;
  private mouseWorldY = WORLD_HEIGHT * 0.5;
  touchMoveX = 0;
  touchMoveY = 0;
  touchAimActive = false;
  touchAimAngle = 0;
  touchButtons = 0;
  private inputSeq = 1;
  private unackedInputs: InputPacket[] = [];
  private remoteInterp = new Map<number, RemoteInterpEntry>();
  private seenEventIds = new Set<number>();
  reconcileCount = 0;

  private onHudUpdate: (snap: HudSnapshot) => void;
  private onErrorCb: (msg: string) => void;

  constructor(onHudUpdate: (snap: HudSnapshot) => void, onError: (msg: string) => void) {
    this.onHudUpdate = onHudUpdate;
    this.onErrorCb = onError;
    this.settings = this.loadSettings();
    this.adaptiveQuality = this.settings.quality;
    this.world = new PaintPhysicsWorld(MapId.PAINT_FACTORY, GameModeId.TURF_PHYSICS);
    this.renderer = new PaintRenderer();
    this.audio = new SoundEngine();
    this.audio.volume = this.settings.volume;
    this.audio.muted = this.settings.muted;

    this.net = new GameNetworkClient({
      onStatus: () => this.emitHud(),
      onWelcome: (id, _token, reconnected) => {
        this.localId = id;
        if (!reconnected) {
          this.screen = ScreenId.LOBBY;
        }
        this.emitHud();
      },
      onLobby: (_code, _hostId, phase, cfg, members) => {
        this.config = cfg;
        this.lobbyMembers = members;
        if (phase === 'LOBBY') {
          this.screen = ScreenId.LOBBY;
        }
        this.emitHud();
      },
      onMatchStart: (cfg, members, countdown) => {
        this.config = cfg;
        this.lobbyMembers = members;
        this.startWorldFromMembers(cfg, members, false, countdown);
        this.screen = ScreenId.PLAYING;
        this.emitHud();
      },
      onSnapshot: (snap) => this.applyServerSnapshot(snap),
      onInkDeltas: (deltas) => this.world.applyCellDeltas(deltas),
      onGimmickSync: (states) => this.applyGimmickSync(states),
      onEvents: (events) => this.processEvents(events),
      onMatchEnd: (summary) => {
        this.summary = summary;
        this.screen = ScreenId.RESULTS;
        this.audio.playMatchEnd();
        this.emitHud();
      },
      onError: (msg) => {
        this.errorToast = msg;
        this.onErrorCb(msg);
      },
    });

    this.startTitleDemo();
  }

  private loadSettings(): SettingsState {
    try {
      const raw = localStorage.getItem('paint_physics_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          ...DEFAULT_SETTINGS,
          ...parsed,
          keyBindings: { ...DEFAULT_SETTINGS.keyBindings, ...(parsed.keyBindings || {}) },
          touch: { ...DEFAULT_SETTINGS.touch, ...(parsed.touch || {}) },
        };
      }
    } catch {
      // ignore
    }
    const isTouch = typeof window !== 'undefined' && (
      navigator.maxTouchPoints > 1 ||
      /iPad|iPhone|iPod|Android/i.test(navigator.userAgent)
    );
    return {
      ...DEFAULT_SETTINGS,
      // Keep iPad/tablets buttery smooth at 60fps with zero GPU thermal throttling
      quality: isTouch ? QualityTier.MEDIUM : DEFAULT_SETTINGS.quality,
    };
  }

  updateSettings(next: SettingsState): void {
    this.settings = next;
    this.adaptiveQuality = next.quality;
    this.audio.volume = next.volume;
    this.audio.muted = next.muted;
    try {
      localStorage.setItem('paint_physics_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
    this.resizeCanvas();
    this.emitHud();
  }

  updateNetSim(next: NetSimConfig): void {
    this.net.netSim = { ...next };
    this.emitHud();
  }

  attachCanvas(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resizeCanvas();

    const onResize = () => this.resizeCanvas();
    const onKeyDown = (e: KeyboardEvent) => {
      this.audio.unlock();
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code) && this.screen === ScreenId.PLAYING) {
        e.preventDefault();
      }
      this.keys.add(e.code);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseWorldX = (e.clientX - rect.left - this.viewportOffX) / Math.max(0.01, this.viewportScale);
      this.mouseWorldY = (e.clientY - rect.top - this.viewportOffY) / Math.max(0.01, this.viewportScale);
    };
    const onMouseDown = (e: MouseEvent) => {
      this.audio.unlock();
      this.mouseButtons |= (1 << e.button);
    };
    const onMouseUp = (e: MouseEvent) => {
      this.mouseButtons &= ~(1 << e.button);
    };
    const onContext = (e: MouseEvent) => {
      if (this.screen === ScreenId.PLAYING) e.preventDefault();
    };
    const onBlur = () => {
      this.keys.clear();
      this.mouseButtons = 0;
    };
    // Scoped iPad double-tap zoom & pinch guard strictly on the playfield canvas
    let lastTouchEnd = 0;
    const onCanvasTouchEnd = (e: TouchEvent) => {
      const now = performance.now();
      if (now - lastTouchEnd <= 320) {
        e.preventDefault();
      }
      lastTouchEnd = now;
    };
    const onGesture = (e: Event) => {
      if (this.screen === ScreenId.PLAYING) {
        e.preventDefault();
      }
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('contextmenu', onContext);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('touchend', onCanvasTouchEnd, { passive: false });
    canvas.addEventListener('gesturestart', onGesture, { passive: false });

    this.lastFrameMs = performance.now();
    const loop = (now: number) => {
      this.tickFrame(now);
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(this.rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('contextmenu', onContext);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('touchend', onCanvasTouchEnd);
      canvas.removeEventListener('gesturestart', onGesture);
      this.canvas = null;
      this.ctx = null;
    };
  }

  private resizeCanvas(): void {
    if (!this.canvas) return;
    const preset = QUALITY_PRESETS[this.adaptiveQuality];
    const dpr = Math.min(window.devicePixelRatio || 1, preset.dprCap);
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
  }

  startTitleDemo(): void {
    this.isOnline = false;
    this.world.isDemo = true;
    this.world.isTraining = false;
    this.world.resetWorld(MapId.PAINT_FACTORY, GameModeId.TURF_PHYSICS);
    this.world.players = [
      createPlayerSim('demo_1', 0, 'DEMO-A', Team.ORANGE, WeaponId.BOUNCE_HAMMER, InkType.BOUNCE, true, Difficulty.HARD, 360, 760),
      createPlayerSim('demo_2', 1, 'DEMO-B', Team.BLUE, WeaponId.INK_BLADE, InkType.SLIP, true, Difficulty.HARD, 1520, 760),
      createPlayerSim('demo_3', 2, 'DEMO-C', Team.ORANGE, WeaponId.PAINT_CANNON, InkType.EXPLODE, true, Difficulty.NORMAL, 640, 480),
      createPlayerSim('demo_4', 3, 'DEMO-D', Team.BLUE, WeaponId.GRAVITY_BRUSH, InkType.GRAVITY, true, Difficulty.NORMAL, 1280, 480),
    ];
    this.screen = ScreenId.TITLE;
    this.emitHud();
  }

  openLocalLobby(): void {
    this.audio.unlock();
    this.net.disconnect();
    this.isOnline = false;
    this.localId = 'local_0';
    this.rebuildLocalLobbyMembers();
    this.screen = ScreenId.LOBBY;
    this.emitHud();
  }

  openOnlineLobby(): void {
    this.audio.unlock();
    this.isOnline = true;
    this.screen = ScreenId.LOBBY;
    this.net.connect(this.playerName);
    this.emitHud();
  }

  createOnlineRoom(): void {
    this.net.sendJson({ type: 'CREATE_ROOM' });
  }

  joinOnlineRoom(code: string): void {
    this.net.sendJson({ type: 'JOIN_ROOM', code });
  }

  quickMatchOnline(): void {
    this.net.sendJson({ type: 'QUICK_MATCH' });
  }

  openWeapons(): void {
    this.screen = ScreenId.WEAPONS;
    this.emitHud();
  }

  openGuide(): void {
    this.screen = ScreenId.GUIDE;
    this.emitHud();
  }

  startTraining(): void {
    this.audio.unlock();
    this.net.disconnect();
    this.isOnline = false;
    this.localId = 'local_0';
    this.world.isDemo = false;
    this.world.isTraining = true;
    this.world.resetWorld(this.config.map, GameModeId.COMBO_ARENA);
    this.world.countdown = 0;
    this.world.players = [
      createPlayerSim(this.localId, 0, this.playerName, Team.ORANGE, this.localWeapon, this.localInk, false, Difficulty.NORMAL, 340, 780),
      createPlayerSim('dummy_1', 1, 'SANDBAG', Team.BLUE, WeaponId.PAINT_PISTOL, InkType.NORMAL, true, Difficulty.EASY, 960, 620),
    ];
    this.screen = ScreenId.PLAYING;
    this.emitHud();
  }

  setLocalLoadout(team: Team, weapon: WeaponId, ink: InkType, name?: string): void {
    this.localTeam = team;
    this.localWeapon = weapon;
    this.localInk = ink;
    if (name !== undefined) this.playerName = name.slice(0, 16) || 'PLAYER';
    if (this.isOnline) {
      this.net.sendJson({ type: 'UPDATE_MEMBER', team, weapon, inkType: ink, name: this.playerName });
    } else {
      this.rebuildLocalLobbyMembers();
    }
    this.emitHud();
  }

  toggleReady(ready: boolean): void {
    if (this.isOnline) {
      this.net.sendJson({ type: 'UPDATE_MEMBER', ready });
    }
  }

  updateRoomConfig(partial: Partial<RoomConfig>): void {
    this.config = { ...this.config, ...partial };
    if (this.isOnline) {
      this.net.sendJson({ type: 'UPDATE_CONFIG', config: this.config });
    } else {
      this.rebuildLocalLobbyMembers();
    }
    this.emitHud();
  }

  private rebuildLocalLobbyMembers(): void {
    const out: LobbyMember[] = [{
      id: this.localId,
      slot: 0,
      name: this.playerName,
      team: this.localTeam,
      weapon: this.localWeapon,
      inkType: this.localInk,
      isBot: false,
      difficulty: this.config.botDifficulty,
      ready: true,
      connected: true,
      ping: 0,
    }];
    const count = Math.max(1, this.config.botCount);
    for (let i = 0; i < count && out.length < 4; i++) {
      const orangeC = out.filter(m => m.team === Team.ORANGE).length;
      const blueC = out.filter(m => m.team === Team.BLUE).length;
      const team = orangeC <= blueC ? Team.ORANGE : Team.BLUE;
      out.push({
        id: `bot_${i}`,
        slot: i + 1,
        name: `CPU-${i + 1}`,
        team,
        weapon: ((i * 2 + 1) % WEAPONS.length) as WeaponId,
        inkType: ((i * 3 + 1) % 13) as InkType,
        isBot: true,
        difficulty: this.config.botDifficulty,
        ready: true,
        connected: true,
        ping: 0,
      });
    }
    this.lobbyMembers = out;
  }

  startMatch(): void {
    this.audio.unlock();
    if (this.isOnline) {
      this.net.sendJson({ type: 'START_MATCH' });
      return;
    }
    this.rebuildLocalLobbyMembers();
    this.startWorldFromMembers(this.config, this.lobbyMembers, false, 3.0);
    this.screen = ScreenId.PLAYING;
    this.emitHud();
  }

  returnToLobby(): void {
    if (this.isOnline) {
      this.net.sendJson({ type: 'RETURN_LOBBY' });
    } else {
      this.screen = ScreenId.LOBBY;
      this.rebuildLocalLobbyMembers();
    }
    this.emitHud();
  }

  returnToTitle(): void {
    this.net.disconnect();
    this.startTitleDemo();
  }

  private startWorldFromMembers(cfg: RoomConfig, members: LobbyMember[], training: boolean, countdown: number): void {
    this.world.isDemo = false;
    this.world.isTraining = training;
    this.world.resetWorld(cfg.map, cfg.mode);
    this.world.countdown = countdown;
    this.world.players = [];
    this.unackedInputs = [];
    this.remoteInterp.clear();
    members.forEach((m, idx) => {
      const spawns = m.team === Team.ORANGE ? this.world.map.spawns.orange : this.world.map.spawns.blue;
      const sp = spawns[idx % spawns.length];
      this.world.players.push(
        createPlayerSim(m.id, m.slot, m.name, m.team, m.weapon, m.inkType, m.isBot, m.difficulty, sp.x, sp.y)
      );
    });
  }

  private gatherLocalInput(): InputPacket {
    const kb = this.settings.keyBindings;
    let moveX = this.touchMoveX;
    let moveY = this.touchMoveY;
    if (this.keys.has(kb.left) || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has(kb.right) || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has(kb.down) || this.keys.has('ArrowDown')) moveY += 1;
    if (this.keys.has(kb.jump) || this.keys.has('ArrowUp')) moveY -= 0.4;
    moveX = Math.max(-1, Math.min(1, moveX));
    moveY = Math.max(-1, Math.min(1, moveY));

    let buttons = this.touchButtons;
    const me = this.world.players.find(p => p.id === this.localId);
    const holdingRagdoll = Boolean(me?.grabTargetId);
    const ropeActive = Boolean(me?.ropeActive);

    if (this.keys.has(kb.jump) || this.keys.has('Space') || this.keys.has('ArrowUp')) buttons |= BTN_JUMP;
    if (this.keys.has(kb.down) || this.keys.has('ArrowDown')) buttons |= BTN_DOWN;
    if (this.keys.has(kb.dash) || this.keys.has('ShiftRight')) buttons |= BTN_DASH;
    if (this.keys.has(kb.heavy)) buttons |= BTN_HEAVY;
    if (this.keys.has(kb.special)) buttons |= BTN_SPECIAL;
    if (this.keys.has(kb.tech)) buttons |= BTN_TECH;
    if (this.keys.has(kb.dive)) buttons |= BTN_DIVE;
    if (this.keys.has(kb.rope)) buttons |= BTN_ROPE;
    if (this.keys.has(kb.grab)) buttons |= BTN_GRAB;
    if (this.keys.has(kb.surf)) buttons |= BTN_SURF;

    // Contextual rope reel controls on PC while attached
    if (ropeActive) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) buttons |= BTN_REEL_IN;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) buttons |= BTN_REEL_OUT;
    }

    // Contextual throw/slam on PC mouse buttons while holding a ragdoll
    if (holdingRagdoll) {
      if (this.mouseButtons & 1) buttons |= BTN_THROW;
      if (this.mouseButtons & 4) buttons |= BTN_SLAM;
    } else {
      if (this.mouseButtons & 1) buttons |= BTN_SHOOT;
      if (this.mouseButtons & 4) buttons |= BTN_LIGHT;
    }

    let aimAngle = this.touchAimAngle;
    if (!this.touchAimActive && me) {
      aimAngle = Math.atan2(this.mouseWorldY - (me.y + me.h * 0.42), this.mouseWorldX - (me.x + me.w * 0.5));
    }

    return {
      seq: this.inputSeq++,
      timestamp: performance.now(),
      moveX,
      moveY,
      aimAngle,
      buttons,
    };
  }

  private applyGimmickSync(states: DecodedGimmickState[]): void {
    for (const s of states) {
      const target = this.world.gimmickStates[s.idx];
      if (!target) continue;
      target.angle = s.angle;
      target.broken = s.broken;
      target.compression = s.compression;
    }
  }

  private applyServerSnapshot(snap: DecodedWorldSnapshot): void {
    this.world.timeLeft = snap.timeLeft;
    this.world.orangeDomPoints = snap.orangeDom;
    this.world.blueDomPoints = snap.blueDom;
    this.world.domProgress = snap.domProgress;
    this.world.domOwner = snap.domOwner;

    for (const sp of snap.players) {
      const p = this.world.players.find(pl => pl.slot === sp.slot);
      if (!p) continue;
      p.hp = sp.hp;
      p.ink = sp.ink;
      p.comboCount = sp.comboCount;
      p.kos = sp.kos;
      p.state = sp.state;
      p.grounded = sp.grounded;
      p.inkDive = sp.inkDive;
      p.surfing = sp.surfing;
      if (p.id !== this.localId) {
        p.ropeActive = sp.ropeActive;
        p.ropeAnchorX = sp.ropeAnchorX;
        p.ropeAnchorY = sp.ropeAnchorY;
        p.ropeLen = sp.ropeLen;
      } else if (sp.ropeActive !== p.ropeActive && Math.abs(sp.x - p.x) > 80) {
        p.ropeActive = sp.ropeActive;
        p.ropeAnchorX = sp.ropeAnchorX;
        p.ropeAnchorY = sp.ropeAnchorY;
        p.ropeLen = sp.ropeLen;
      }

      if (p.id === this.localId) {
        // Server reconciliation for local player!
        this.unackedInputs = this.unackedInputs.filter(inp => inp.seq > sp.lastSeq);
        const err = Math.hypot(sp.x - p.x, sp.y - p.y);
        if (err > 120) {
          // Large desync: snap cleanly
          p.x = sp.x; p.y = sp.y; p.vx = sp.vx; p.vy = sp.vy;
          this.reconcileCount++;
        } else if (err > 10) {
          // Smooth error damping toward authoritative server state
          p.x += (sp.x - p.x) * 0.28;
          p.y += (sp.y - p.y) * 0.28;
          p.vx = p.vx * 0.72 + sp.vx * 0.28;
          p.vy = p.vy * 0.72 + sp.vy * 0.28;
          this.reconcileCount++;
        }
        if (sp.state === PlayerState.RAGDOLL && sp.ragdollNodes) {
          for (let i = 0; i < Math.min(sp.ragdollNodes.length, p.ragdollNodes.length); i++) {
            p.ragdollNodes[i].x += (sp.ragdollNodes[i].x - p.ragdollNodes[i].x) * 0.45;
            p.ragdollNodes[i].y += (sp.ragdollNodes[i].y - p.ragdollNodes[i].y) * 0.45;
          }
        }
      } else {
        // Remote entity snapshot interpolation buffer!
        this.remoteInterp.set(sp.slot, {
          fromX: p.x, fromY: p.y,
          toX: sp.x, toY: sp.y,
          alpha: 0,
          targetAim: sp.aimAngle,
        });
        p.vx = sp.vx;
        p.vy = sp.vy;
        if (sp.state === PlayerState.RAGDOLL && sp.ragdollNodes) {
          for (let i = 0; i < Math.min(sp.ragdollNodes.length, p.ragdollNodes.length); i++) {
            p.ragdollNodes[i].x = sp.ragdollNodes[i].x;
            p.ragdollNodes[i].y = sp.ragdollNodes[i].y;
          }
        }
      }
    }
  }

  private processEvents(events: SimEvent[]): void {
    const preset = QUALITY_PRESETS[this.adaptiveQuality];
    for (const ev of events) {
      if (ev.id !== undefined) {
        if (this.seenEventIds.has(ev.id)) continue;
        this.seenEventIds.add(ev.id);
        if (this.seenEventIds.size > 256) this.seenEventIds.clear();
      }
      switch (ev.type) {
        case 'SHOOT':
          this.audio.playShoot(ev.weapon ?? WeaponId.PAINT_PISTOL);
          break;
        case 'SPLASH':
          this.renderer.spawnSplash(ev.x, ev.y, ev.team ?? Team.ORANGE, ev.inkType ?? InkType.NORMAL, ev.amount ?? 6, preset, (ev.amount ?? 6) === 1);
          if ((ev.amount ?? 6) >= 5) this.audio.playSplat(0.5);
          break;
        case 'HIT':
          this.audio.playHit(ev.power ?? 400, 1);
          this.renderer.spawnSplash(ev.x, ev.y, ev.team ?? Team.ORANGE, InkType.NORMAL, 8, preset);
          this.renderer.addShake(Math.min(10, (ev.power ?? 400) / 110), preset);
          if ((ev.power ?? 0) > 800) this.hitstopTimer = 0.032;
          if ((ev.amount ?? 0) > 0) {
            this.renderer.spawnCallout(ev.x, ev.y - 16, `${ev.amount}`, '#FFFFFF', 26, ev.text);
          } else if (ev.text) {
            this.renderer.spawnCallout(ev.x, ev.y - 18, ev.text, '#FEF08A', 24);
          }
          break;
        case 'EXPLODE':
          this.audio.playExplode();
          this.renderer.spawnExplosion(ev.x, ev.y, ev.amount ?? 120, ev.team ?? Team.ORANGE, ev.inkType ?? InkType.EXPLODE, preset);
          break;
        case 'BOUNCE':
          this.audio.playBounce(ev.power ?? 500);
          break;
        case 'TECH':
          this.audio.playTech();
          this.renderer.spawnCallout(ev.x, ev.y - 28, ev.text || 'TECH!', '#38BDF8', ev.text === 'COMBO BREAK!' ? 32 : 22);
          break;
        case 'KO':
          this.audio.playKO();
          this.renderer.spawnExplosion(ev.x, ev.y, 175, ev.team ?? Team.ORANGE, InkType.NORMAL, preset);
          this.renderer.spawnCallout(ev.x, ev.y - 30, 'KO!', '#FEF08A', 42, ev.text);
          break;
        case 'ROPE_ATTACH':
          this.audio.playRope();
          this.renderer.spawnSplash(ev.x, ev.y, ev.team ?? Team.ORANGE, ev.inkType ?? InkType.NORMAL, 6, preset);
          break;
        case 'MIX_REACTION':
          this.audio.playReaction();
          this.renderer.spawnExplosion(ev.x, ev.y, Math.min(180, ev.amount ?? 120), ev.team ?? Team.ORANGE, ev.inkType ?? InkType.NORMAL, preset);
          this.renderer.spawnCallout(ev.x, ev.y - 28, ev.text || 'MIX!', ev.color || '#67E8F9', 26, 'INK REACTION');
          break;
        case 'SPECIAL_COMBO':
          this.audio.playSpecialCombo();
          this.renderer.spawnCallout(ev.x, ev.y - 42, ev.text || 'SPECIAL!', '#FACC15', 34, `+${ev.amount ?? 200} PT`);
          break;
        case 'GIMMICK_BREAK':
          this.audio.playExplode();
          this.renderer.addShake(10, preset);
          this.renderer.spawnCallout(ev.x, ev.y - 20, ev.text || 'BREAK!', '#F59E0B', 26);
          break;
        case 'COUNTDOWN':
          this.audio.playCountdown(ev.amount ?? 0);
          break;
        case 'MATCH_END':
          this.audio.playMatchEnd();
          break;
      }
    }
  }

  private tickFrame(nowMs: number): void {
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    // FPS tracking & automatic quality particle reduction when FPS drops
    this.fpsAccum += rawDt;
    this.fpsFrames++;
    if (this.fpsAccum >= 0.75) {
      this.fps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsAccum = 0;
      this.fpsFrames = 0;
      const tiers = [QualityTier.ULTRA, QualityTier.HIGH, QualityTier.MEDIUM, QualityTier.LOW, QualityTier.MINIMUM];
      const targetIdx = tiers.indexOf(this.settings.quality);
      if (this.fps < 42) {
        const nextIdx = Math.min(tiers.length - 1, Math.max(targetIdx, tiers.indexOf(this.adaptiveQuality) + 1));
        this.adaptiveQuality = tiers[nextIdx];
      } else if (this.fps > 56 && this.adaptiveQuality !== this.settings.quality) {
        this.adaptiveQuality = this.settings.quality;
      }
    }

    this.net.tickStats(rawDt);

    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= rawDt;
    } else {
      this.accumulator += rawDt;
      let steps = 0;
      while (this.accumulator >= FIXED_DT && steps < 4) {
        this.stepSimulation(FIXED_DT);
        this.accumulator -= FIXED_DT;
        steps++;
      }
    }

    // Interpolate remote entities smoothly
    const interpSpeed = 12 * (this.net.jitter > 25 ? 0.75 : 1.0);
    for (const [slot, entry] of this.remoteInterp.entries()) {
      const p = this.world.players.find(pl => pl.slot === slot);
      if (!p) continue;
      entry.alpha = Math.min(1, entry.alpha + rawDt * interpSpeed);
      if (p.state !== PlayerState.RAGDOLL) {
        p.x = entry.fromX + (entry.toX - entry.fromX) * entry.alpha;
        p.y = entry.fromY + (entry.toY - entry.fromY) * entry.alpha;
      }
      p.aimAngle = entry.targetAim;
    }

    this.renderer.updateEffects(rawDt);

    // Render full 2D viewport
    if (this.ctx && this.canvas) {
      const xform = this.renderer.render(
        this.ctx,
        this.canvas.width,
        this.canvas.height,
        this.world,
        this.localId,
        QUALITY_PRESETS[this.adaptiveQuality]
      );
      const dpr = this.canvas.width / Math.max(1, window.innerWidth);
      this.viewportScale = xform.scale / dpr;
      this.viewportOffX = xform.offsetX / dpr;
      this.viewportOffY = xform.offsetY / dpr;
    }

    this.hudEmitTimer += rawDt;
    if (this.hudEmitTimer >= 0.08) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }
  }

  private stepSimulation(dt: number): void {
    const inputs = new Map<string, InputPacket>();

    if (this.screen === ScreenId.TITLE || this.world.isDemo) {
      for (const p of this.world.players) {
        inputs.set(p.id, generateBotInput(this.world, p, dt));
      }
      this.world.step(inputs, dt);
      if (this.world.events.length > 0) {
        this.world.events.length = 0; // quiet background demo
      }
      return;
    }

    if (this.screen !== ScreenId.PLAYING) return;

    if (this.isOnline) {
      // Client-side prediction for local player + binary input send!
      const pkt = this.gatherLocalInput();
      this.unackedInputs.push(pkt);
      if (this.unackedInputs.length > 90) this.unackedInputs.shift();
      this.net.sendInput(pkt);
      const localOnly = new Map<string, InputPacket>([[this.localId, pkt]]);

      // Snapshot remote player kinematics & server-authoritative timer so local prediction never fights interpolation
      const savedTimeLeft = this.world.timeLeft;
      const savedMatchEnded = this.world.matchEnded;
      const savedMatchActive = this.world.matchActive;
      const savedRemotes = this.world.players
        .filter(p => p.id !== this.localId)
        .map(p => ({ p, x: p.x, y: p.y, vx: p.vx, vy: p.vy, hp: p.hp, ink: p.ink, state: p.state }));

      this.world.step(localOnly, dt);
      this.world.events.length = 0; // authoritative events arrive from server
      this.world.timeLeft = savedTimeLeft;
      this.world.matchEnded = savedMatchEnded;
      this.world.matchActive = savedMatchActive;
      for (const s of savedRemotes) {
        s.p.x = s.x; s.p.y = s.y; s.p.vx = s.vx; s.p.vy = s.vy;
        s.p.hp = s.hp; s.p.ink = s.ink; s.p.state = s.state;
      }
      return;
    }

    // Offline local / CPU / Training mode
    for (const p of this.world.players) {
      if (p.isBot) {
        if (this.world.isTraining) {
          inputs.set(p.id, { seq: 1, timestamp: 0, moveX: 0, moveY: 0, aimAngle: Math.PI, buttons: 0 });
        } else {
          inputs.set(p.id, generateBotInput(this.world, p, dt));
        }
      } else {
        inputs.set(p.id, this.gatherLocalInput());
      }
    }

    this.world.step(inputs, dt);
    if (this.world.events.length > 0) {
      this.processEvents(this.world.events.splice(0, this.world.events.length));
    }

    if (this.world.matchEnded && !this.world.isTraining) {
      this.summary = this.world.buildSummary();
      this.screen = ScreenId.RESULTS;
      this.emitHud();
    }
  }

  private emitHud(): void {
    const turf = this.world.getTurfRatios();
    const me = this.world.players.find(p => p.id === this.localId) ?? null;
    const wp = me ? WEAPONS[me.weapon] : WEAPONS[0];
    const ragdollBodyCount = this.world.players.filter(p => p.state === PlayerState.RAGDOLL).length * 10;

    this.onHudUpdate({
      screen: this.screen,
      mode: this.world.modeId,
      map: this.world.mapId,
      isOnline: this.isOnline,
      roomCode: this.net.roomCode,
      connectionStatus: this.net.status,
      timeLeft: this.world.timeLeft,
      countdown: this.world.countdown,
      orangeTurf: Number(turf.orange.toFixed(1)),
      blueTurf: Number(turf.blue.toFixed(1)),
      orangeDomPoints: Math.round(this.world.orangeDomPoints),
      blueDomPoints: Math.round(this.world.blueDomPoints),
      domOwner: this.world.domOwner,
      domProgress: this.world.domProgress,
      orangeKos: this.world.orangeKos,
      blueKos: this.world.blueKos,
      localPlayer: me ? {
        id: me.id,
        name: me.name,
        team: me.team,
        hp: Math.round(me.hp),
        maxHp: me.maxHp,
        ink: Math.round(me.ink),
        maxInk: me.maxInk,
        state: me.state,
        weapon: me.weapon,
        inkType: me.inkType,
        onInkType: me.onInkType,
        onInkOwner: me.onInkOwner,
        shootCdRatio: Math.min(1, me.shootCooldown / Math.max(0.01, wp.shootCooldown)),
        heavyCdRatio: Math.min(1, me.heavyCooldown / Math.max(0.01, wp.heavyCooldown)),
        specialCdRatio: Math.min(1, me.specialCooldown / Math.max(0.01, wp.specialCooldown)),
        dashCdRatio: Math.min(1, me.dashCooldown / 0.65),
        comboCount: me.comboCount,
        comboDamage: Math.round(me.comboDamage),
        comboInkGain: Math.round(me.comboInkGain),
        comboMult: me.comboMult,
        comboName: me.comboName,
        comboTimer: me.comboTimer,
        kos: me.kos,
        respawnTimer: me.respawnTimer,
        invulnTimer: Number(me.invulnTimer.toFixed(2)),
        // v1.1 Live Context HUD flags
        ropeActive: me.ropeActive,
        ropeLenMeters: Number((me.ropeLen / PX_PER_METER).toFixed(1)),
        surfing: me.surfing,
        grabbingEnemy: Boolean(me.grabTargetId),
        grabbedByEnemy: Boolean(me.grabbedById),
        grabCdRatio: Math.min(1, me.grabCooldown / RAGDOLL_GRAB_CONFIG.cooldownSec),
        specialComboLabel: me.specialComboLabel,
        specialComboTimer: Number(me.specialComboTimer.toFixed(2)),
      } : null,
      fps: this.fps,
      ping: this.isOnline ? this.net.ping : (this.net.netSim.enabled ? Math.round(this.net.netSim.latencyMs / 2) : 0),
      rtt: this.isOnline ? this.net.rtt : (this.net.netSim.enabled ? this.net.netSim.latencyMs : 0),
      jitter: this.isOnline ? this.net.jitter : (this.net.netSim.enabled ? this.net.netSim.jitterMs : 0),
      packetLossPct: this.net.packetLossPct,
      bandwidthKbps: this.net.bandwidthKbps,
      physicsMs: Number(this.world.lastPhysicsMs.toFixed(2)),
      ragdollBodyCount,
      particleCount: this.renderer.getActiveParticleCount(),
      paintedCellCount: this.world.paintedCellCount,
      totalCellCount: this.world.cells.length,
      serverDelayMs: this.net.serverDelayMs,
      reconcileCount: this.reconcileCount,
      qualityActive: this.adaptiveQuality,
      lobbyMembers: this.lobbyMembers,
      localId: this.localId,
      isHost: !this.isOnline || this.net.hostId === this.localId || this.lobbyMembers.length <= 1,
      summary: this.summary,
      netSim: { ...this.net.netSim },
    });
  }
}

export { INK_TYPES };
