import {
  CpuDifficulty,
  DrawRequestPayload,
  FIXED_DT,
  GameMode,
  GameSnapshot,
  MapId,
  MatchResultSummary,
  PlayerCustomization,
  PlayerInputState,
} from '../../shared/types';
import { BlackboardSimulation, SimPlayerConfig } from '../../shared/simulation';
import { CpuBrainState, createCpuBrain, stepCpuAI } from '../../shared/cpuAi';
import { generateId } from '../../shared/geometry';

const CPU_POOL: Array<{ name: string; color: string; hat: PlayerCustomization['hat']; weapon: PlayerCustomization['weapon'] }> = [
  { name: 'チョーク丸', color: '#F7D560', hat: 'headband', weapon: 'chalk_sling' },
  { name: 'イレーサー君', color: '#F27D7A', hat: 'cap', weapon: 'giant_eraser' },
  { name: '三角定規', color: '#72CCF0', hat: 'glasses', weapon: 'ruler_blade' },
  { name: 'ノートマン', color: '#88DE9D', hat: 'halo', weapon: 'notebook' },
  { name: 'コンパス姫', color: '#C796EA', hat: 'crown', weapon: 'compass' },
  { name: '粉塵ロボ', color: '#F6AA68', hat: 'cap', weapon: 'chalk_launcher' },
  { name: '青ボウ先輩', color: '#6BC5E8', hat: 'headband', weapon: 'blue_bow' },
];

export class LocalBattleEngine {
  private sim: BlackboardSimulation;
  private brains = new Map<string, CpuBrainState>();
  private loopId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private latestSnapshot: GameSnapshot | null = null;
  private isDemoMode: boolean;
  private isPracticeMode: boolean;
  private onEnded?: (summary: MatchResultSummary) => void;
  public selfId: string;

  constructor(opts: {
    mode: GameMode;
    mapId: MapId;
    difficulty: CpuDifficulty;
    playerCount: number;
    casualEvents: boolean;
    selfCustom: PlayerCustomization;
    demoMode?: boolean;
    practiceMode?: boolean;
    onEnded?: (summary: MatchResultSummary) => void;
  }) {
    this.isDemoMode = opts.demoMode ?? false;
    this.isPracticeMode = opts.practiceMode ?? false;
    this.onEnded = opts.onEnded;
    this.selfId = 'local_player';

    const configs: SimPlayerConfig[] = [];
    if (this.isDemoMode) {
      // Two lively autonomous stick figures fighting on the Title screen!
      configs.push({
        id: 'demo_1',
        name: 'CHALK',
        chalkColor: '#F2F0E6',
        hat: 'headband',
        isCpu: true,
        cpuDifficulty: 'normal',
        team: 0,
        weapon: 'chalk_sword',
        elements: ['red', 'yellow'],
      });
      configs.push({
        id: 'demo_2',
        name: 'SLING',
        chalkColor: '#F7D560',
        hat: 'cap',
        isCpu: true,
        cpuDifficulty: 'normal',
        team: 1,
        weapon: 'chalk_sling',
        elements: ['blue', 'green'],
      });
      this.selfId = 'demo_1';
    } else if (this.isPracticeMode) {
      configs.push({
        id: this.selfId,
        name: opts.selfCustom.name,
        chalkColor: opts.selfCustom.chalkColor,
        hat: opts.selfCustom.hat,
        isCpu: false,
        team: 0,
        weapon: opts.selfCustom.weapon,
        elements: opts.selfCustom.elements,
      });
      configs.push({
        id: 'dummy_target',
        name: 'サンドバッグ君',
        chalkColor: '#F7D560',
        hat: 'glasses',
        isCpu: false, // stationary dummy target for practicing combos & drawings!
        team: 1,
        weapon: 'chalk_sword',
        elements: ['white', 'green'],
      });
    } else {
      configs.push({
        id: this.selfId,
        name: opts.selfCustom.name,
        chalkColor: opts.selfCustom.chalkColor,
        hat: opts.selfCustom.hat,
        isCpu: false,
        team: 0,
        weapon: opts.selfCustom.weapon,
        elements: opts.selfCustom.elements,
      });

      const cpuCount = Math.max(1, Math.min(7, opts.playerCount - 1));
      for (let i = 0; i < cpuCount; i++) {
        const tmpl = CPU_POOL[i % CPU_POOL.length];
        configs.push({
          id: generateId('cpu'),
          name: tmpl.name,
          chalkColor: tmpl.color,
          hat: tmpl.hat,
          isCpu: true,
          cpuDifficulty: opts.difficulty,
          team: opts.mode === 'team' || opts.mode === 'domination' ? (i + 1) % 2 : i + 1,
          weapon: tmpl.weapon,
          elements: ['red', 'green'],
        });
      }
    }

    this.sim = new BlackboardSimulation({
      mode: opts.mode,
      mapId: opts.mapId,
      casualEvents: this.isPracticeMode ? false : opts.casualEvents,
      players: configs,
      skipCountdown: this.isDemoMode || this.isPracticeMode,
    });
    this.latestSnapshot = this.sim.getSnapshot(false);
  }

  public start(): void {
    this.stop();
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.accumulator += dt;

      while (this.accumulator >= FIXED_DT) {
        if (this.isPracticeMode) {
          this.sim.timeRemaining = 599;
          const selfP = this.sim.players.find((p) => p.id === this.selfId);
          if (selfP && selfP.alive) {
            selfP.chalk = Math.min(selfP.maxChalk, selfP.chalk + 18 * FIXED_DT);
          }
        }
        const worldSnap = this.sim.getSnapshot(false);
        for (const p of this.sim.players) {
          if (!p.isCpu) continue;
          let brain = this.brains.get(p.id);
          if (!brain) {
            brain = createCpuBrain();
            this.brains.set(p.id, brain);
          }
          const aiInput = stepCpuAI(p, brain, worldSnap, FIXED_DT);
          this.sim.setInput(p.id, aiInput);
          if (brain.wantsDraw) {
            this.sim.requestDraw(p.id, brain.wantsDraw);
          }
        }
        this.sim.step(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }

      this.latestSnapshot = this.sim.getSnapshot(true);

      if (this.sim.phase === 'ended') {
        if (this.isDemoMode) {
          // Seamlessly restart title duel
          this.sim.reset(
            this.sim.players.map((p) => ({
              id: p.id,
              name: p.name,
              chalkColor: p.chalkColor,
              hat: p.hat,
              isCpu: true,
              cpuDifficulty: 'normal',
              team: p.team,
              weapon: p.weapon,
              elements: p.elements,
            })),
            true
          );
        } else {
          this.onEnded?.(this.sim.getResultSummary());
          this.stop();
          return;
        }
      }

      this.loopId = requestAnimationFrame(tick);
    };
    this.loopId = requestAnimationFrame(tick);
  }

  public stop(): void {
    if (this.loopId !== null) {
      cancelAnimationFrame(this.loopId);
      this.loopId = null;
    }
  }

  public setInput(input: PlayerInputState): void {
    if (this.isDemoMode) return;
    this.sim.setInput(this.selfId, input);
  }

  public draw(payload: DrawRequestPayload): { ok: boolean; reason?: string } {
    if (this.isDemoMode) return { ok: false };
    return this.sim.requestDraw(this.selfId, payload);
  }

  public getSnapshot(): GameSnapshot | null {
    return this.latestSnapshot;
  }
}
