import { GameSettings, SimEvent, WeaponId } from './types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private seGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private unlocked = false;
  private settings: { master: number; se: number; bgm: number } = {
    master: 0.65,
    se: 0.85,
    bgm: 0.35,
  };

  public applySettings(s: GameSettings) {
    this.settings = {
      master: s.masterVolume,
      se: s.seVolume,
      bgm: s.bgmVolume,
    };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(s.masterVolume, this.ctx.currentTime, 0.04);
    }
    if (this.seGain && this.ctx) {
      this.seGain.gain.setTargetAtTime(s.seVolume, this.ctx.currentTime, 0.04);
    }
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(s.bgmVolume * 0.28, this.ctx.currentTime, 0.06);
    }
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.masterGain = this.ctx.createGain();
      this.seGain = this.ctx.createGain();
      this.bgmGain = this.ctx.createGain();

      this.masterGain.gain.value = this.settings.master;
      this.seGain.gain.value = this.settings.se;
      this.bgmGain.gain.value = this.settings.bgm * 0.28;

      this.seGain.connect(this.masterGain);
      this.bgmGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.unlocked) {
      this.unlocked = true;
      this.startBgmLoop();
    }
  }

  private startBgmLoop() {
    if (this.bgmTimer !== null || !this.ctx || !this.bgmGain) return;
    // Ambient rhythmic cosmic bass/pad progression
    const bassNotes = [55, 55, 65.41, 49, 55, 73.42, 65.41, 49];
    const arpNotes = [220, 261.63, 329.63, 392, 329.63, 293.66, 261.63, 196];
    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.ctx.state !== 'running') return;
      if (this.settings.master < 0.01 || this.settings.bgm < 0.01) return;
      const now = this.ctx.currentTime;
      const bassFreq = bassNotes[this.bgmStep % bassNotes.length];
      const arpFreq = arpNotes[(this.bgmStep * 2) % arpNotes.length];

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(bassFreq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      osc.connect(gain);
      gain.connect(this.bgmGain);
      osc.start(now);
      osc.stop(now + 0.46);

      if (this.bgmStep % 2 === 0) {
        const arp = this.ctx.createOscillator();
        const ag = this.ctx.createGain();
        arp.type = 'sine';
        arp.frequency.setValueAtTime(arpFreq, now);
        ag.gain.setValueAtTime(0.001, now);
        ag.gain.linearRampToValueAtTime(0.09, now + 0.02);
        ag.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        arp.connect(ag);
        ag.connect(this.bgmGain);
        arp.start(now);
        arp.stop(now + 0.3);
      }

      this.bgmStep += 1;
    }, 480);
  }

  public dispose() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume = 0.25,
    delay = 0
  ) {
    if (!this.ctx || !this.seGain || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freq), t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t + duration);
    }
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(g);
    g.connect(this.seGain);
    osc.start(t);
    osc.stop(t + duration + 0.02);
  }

  private noise(duration: number, volume = 0.18, filterFreq = 900) {
    if (!this.ctx || !this.seGain || this.ctx.state !== 'running') return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.value = volume;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.seGain);
    src.start();
  }

  public playShoot(weapon?: WeaponId) {
    switch (weapon) {
      case 'rocket':
        this.tone(180, 65, 0.22, 'sawtooth', 0.22);
        this.noise(0.18, 0.16, 1200);
        break;
      case 'blackhole':
        this.tone(240, 75, 0.28, 'sine', 0.24);
        this.tone(120, 52, 0.3, 'triangle', 0.16);
        break;
      case 'solar':
        this.tone(540, 190, 0.16, 'triangle', 0.2);
        break;
      case 'crescent':
        this.tone(620, 420, 0.12, 'sine', 0.16);
        this.tone(420, 780, 0.12, 'triangle', 0.12, 0.06);
        break;
      case 'meteor':
        this.tone(130, 42, 0.24, 'square', 0.2);
        this.noise(0.16, 0.18, 520);
        break;
      case 'satellite':
        this.tone(1240, 520, 0.09, 'sawtooth', 0.1);
        break;
      case 'wormhole':
        this.tone(420, 920, 0.18, 'sine', 0.18);
        break;
      case 'comet':
        this.tone(940, 360, 0.14, 'triangle', 0.16);
        break;
      case 'telescope':
        this.tone(1480, 260, 0.22, 'sawtooth', 0.18);
        this.tone(2200, 880, 0.16, 'sine', 0.14);
        this.noise(0.14, 0.16, 2200);
        break;
      default:
        this.tone(360, 160, 0.12, 'triangle', 0.15);
    }
  }

  public playEvent(ev: SimEvent, localId: string) {
    const isLocal = ev.playerId === localId || ev.targetId === localId || ev.attackerId === localId;
    const volScale = isLocal ? 1.0 : 0.45;
    switch (ev.type) {
      case 'shoot':
        if (isLocal) this.playShoot(ev.weaponId);
        break;
      case 'skill':
        if (ev.weaponId === 'rocket') {
          this.noise(0.42, 0.22 * volScale, 1400);
          this.tone(140, 260, 0.4, 'sawtooth', 0.16 * volScale);
        } else if (ev.weaponId === 'blackhole') {
          this.tone(110, 42, 0.55, 'sine', 0.28 * volScale);
          this.tone(220, 68, 0.45, 'triangle', 0.18 * volScale);
        } else if (ev.weaponId === 'wormhole') {
          this.tone(320, 1180, 0.25, 'sine', 0.2 * volScale);
        } else if (ev.weaponId === 'telescope') {
          this.tone(520, 1040, 0.22, 'sine', 0.2 * volScale, 0);
          this.tone(780, 1560, 0.28, 'triangle', 0.16 * volScale, 0.08);
        } else {
          this.tone(280, 620, 0.26, 'sawtooth', 0.16 * volScale);
        }
        break;
      case 'attach':
        if (isLocal) this.tone(240, 420, 0.08, 'triangle', 0.16);
        break;
      case 'detach':
        if (isLocal) this.tone(390, 190, 0.09, 'sine', 0.14);
        break;
      case 'edge_snap':
        if (isLocal) this.tone(680, 520, 0.045, 'square', 0.08);
        break;
      case 'jump':
        if (isLocal) this.tone(210, 480, 0.11, 'triangle', 0.14);
        break;
      case 'dash':
        this.noise(0.12, 0.14 * volScale, 1800);
        this.tone(420, 190, 0.11, 'sine', 0.14 * volScale);
        break;
      case 'hit':
        this.tone(240, 95, 0.12, 'square', 0.18 * volScale);
        this.noise(0.08, 0.1 * volScale, 900);
        break;
      case 'ragdoll_bounce':
        this.tone(160, 72, 0.11, 'triangle', 0.14 * volScale);
        break;
      case 'explosion':
      case 'asteroid_break':
        this.noise(0.32, 0.24 * volScale, 680);
        this.tone(110, 32, 0.34, 'sawtooth', 0.2 * volScale);
        break;
      case 'ko':
        this.tone(480, 120, 0.36, 'sawtooth', 0.24);
        this.noise(0.36, 0.22, 850);
        break;
      case 'portal':
        this.tone(540, 1080, 0.14, 'sine', 0.18 * volScale);
        this.tone(1080, 440, 0.18, 'triangle', 0.12 * volScale, 0.06);
        break;
      case 'disaster_warn':
        this.tone(580, 420, 0.22, 'sawtooth', 0.16, 0);
        this.tone(580, 420, 0.22, 'sawtooth', 0.16, 0.3);
        break;
      case 'disaster_start':
        this.tone(200, 62, 0.6, 'sawtooth', 0.22);
        this.noise(0.45, 0.18, 900);
        break;
      case 'victory':
        this.tone(392, 392, 0.16, 'triangle', 0.22, 0);
        this.tone(523.25, 523.25, 0.18, 'triangle', 0.22, 0.14);
        this.tone(659.25, 659.25, 0.2, 'triangle', 0.22, 0.28);
        this.tone(783.99, 783.99, 0.45, 'triangle', 0.25, 0.42);
        break;
      case 'defeat':
        this.tone(330, 330, 0.18, 'sawtooth', 0.16, 0);
        this.tone(293.66, 293.66, 0.2, 'sawtooth', 0.16, 0.18);
        this.tone(246.94, 196, 0.42, 'sawtooth', 0.18, 0.36);
        break;
      case 'catch':
        if (isLocal) this.tone(560, 880, 0.1, 'sine', 0.16);
        break;
      case 'special_ko':
        this.tone(440, 880, 0.14, 'triangle', 0.24, 0);
        this.tone(660, 1180, 0.22, 'sine', 0.22, 0.08);
        break;
      case 'item_pickup':
        if (isLocal) {
          this.tone(520, 780, 0.09, 'sine', 0.18, 0);
          this.tone(780, 1040, 0.12, 'triangle', 0.16, 0.06);
        }
        break;
      case 'reflect':
        this.tone(1120, 1680, 0.08, 'sine', 0.15 * volScale);
        break;
      case 'uranium_warn':
        this.tone(320, 640, 0.2, 'sawtooth', 0.16 * volScale);
        this.tone(640, 320, 0.2, 'sawtooth', 0.16 * volScale, 0.22);
        break;
      case 'uranium_blast':
        this.noise(0.45, 0.28 * volScale, 520);
        this.tone(95, 28, 0.45, 'sawtooth', 0.25 * volScale);
        break;
      case 'shield_block':
        if (isLocal) this.tone(740, 420, 0.14, 'triangle', 0.22);
        break;
      case 'emergency_thrust':
        if (isLocal) {
          this.noise(0.18, 0.2, 2200);
          this.tone(300, 620, 0.16, 'sawtooth', 0.18);
        }
        break;
      case 'surface_grab':
        if (isLocal) this.tone(280, 460, 0.09, 'square', 0.12);
        break;
      case 'wall_kick':
        if (isLocal) this.tone(260, 640, 0.12, 'triangle', 0.18);
        break;
      case 'orbit_lap':
        if (isLocal) this.tone(660, 990, 0.1, 'sine', 0.12);
        break;
      case 'observation_end':
        if (isLocal) this.tone(620, 280, 0.16, 'sine', 0.14);
        break;
    }
  }
}

export const gameAudio = new GameAudioEngine();
